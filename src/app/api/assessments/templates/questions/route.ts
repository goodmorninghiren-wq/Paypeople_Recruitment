import { db } from "@/lib/db";
import { handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { invalidateOrgCache } from "@/lib/cache";

const ALLOWED_TYPES = new Set(["mcq_single", "mcq_multi", "dropdown", "descriptive"]);

async function recalcTemplateMarks(templateId: string, organizationId?: string) {
  const qs = await db.assessmentQuestion.findMany({ where: { templateId }, select: { marks: true } });
  const total = qs.reduce((acc, q) => acc + q.marks, 0);
  await db.assessmentTemplate.update({ where: { id: templateId }, data: { totalMarks: Number(total.toFixed(2)) } });
  if (organizationId) {
    invalidateOrgCache(organizationId, ["assessment_templates", "assessment_assignments"]);
  }
}

function validateObjective(type: string, options: string[], correctAnswers: string[]) {
  if (type === "descriptive") return;
  if (options.length < 2) throw new ApiError(400, "Objective questions require at least 2 options");
  if (correctAnswers.length === 0) throw new ApiError(400, "Select at least 1 correct answer");
  const optSet = new Set(options.map((o) => o.toLowerCase()));
  for (const ans of correctAnswers) {
    if (!optSet.has(ans.toLowerCase())) {
      throw new ApiError(400, `Correct answer "${ans}" must match one of the options`);
    }
  }
}

/** GET — Org-wide Question Bank for searching & reusing questions across templates */
export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    const sp = new URL(req.url).searchParams;
    const excludeTemplateId = sp.get("excludeTemplateId") || "";
    const q = (sp.get("q") || "").trim().toLowerCase();
    const type = sp.get("type") || "";
    const topic = sp.get("topic") || "";

    const items = await db.assessmentQuestion.findMany({
      where: {
        template: { organizationId: user.organizationId },
        ...(excludeTemplateId ? { templateId: { not: excludeTemplateId } } : {}),
        ...(type && type !== "all" ? { type } : {}),
        ...(topic && topic !== "all" ? { topic } : {}),
      },
      include: {
        template: { select: { id: true, name: true, department: true } },
        section: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const filtered = q
      ? items.filter(
          (item) =>
            item.prompt.toLowerCase().includes(q) ||
            item.topic.toLowerCase().includes(q) ||
            item.template.name.toLowerCase().includes(q)
        )
      : items;

    return json(filtered);
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);
    const templateId = str(body.templateId);
    const tpl = await db.assessmentTemplate.findFirst({ where: { id: templateId, organizationId: user.organizationId } });
    if (!tpl) throw new ApiError(404, "Template not found");

    // 1. Add section
    if (body.kind === "section") {
      const title = str(body.title).trim();
      if (!title) throw new ApiError(400, "Section title is required");
      const count = await db.assessmentSection.count({ where: { templateId } });
      const sec = await db.assessmentSection.create({
        data: { templateId, title, description: str(body.description).trim(), order: count + 1 },
      });
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json(sec, 201);
    }

    // 2. Duplicate an existing question
    if (body.action === "duplicate") {
      const sourceId = str(body.questionId);
      const src = await db.assessmentQuestion.findFirst({
        where: { id: sourceId, template: { organizationId: user.organizationId } },
      });
      if (!src) throw new ApiError(404, "Question not found");
      const count = await db.assessmentQuestion.count({ where: { templateId } });
      const dup = await db.assessmentQuestion.create({
        data: {
          templateId,
          sectionId: src.sectionId,
          type: src.type,
          prompt: `${src.prompt} (Copy)`,
          topic: src.topic,
          optionsJson: src.optionsJson,
          correctAnswerJson: src.correctAnswerJson,
          explanation: src.explanation,
          marks: src.marks,
          negativeMarks: src.negativeMarks,
          partialMarking: src.partialMarking,
          minChars: src.minChars,
          maxChars: src.maxChars,
          maxWords: src.maxWords,
          order: count + 1,
        },
      });
      await recalcTemplateMarks(templateId, user.organizationId);
      return json(dup, 201);
    }

    // 3. Import questions from org Question Bank
    if (body.action === "import_from_bank") {
      const questionIds = Array.isArray(body.questionIds) ? body.questionIds.map(String) : [];
      if (questionIds.length === 0) throw new ApiError(400, "Select at least one question to import");
      const targetSectionId = str(body.sectionId).trim() || null;

      const bankQs = await db.assessmentQuestion.findMany({
        where: { id: { in: questionIds }, template: { organizationId: user.organizationId } },
      });
      if (bankQs.length === 0) throw new ApiError(404, "No valid questions found in your organisation");

      let nextOrder = (await db.assessmentQuestion.count({ where: { templateId } })) + 1;
      const created = await db.$transaction(
        bankQs.map((src) =>
          db.assessmentQuestion.create({
            data: {
              templateId,
              sectionId: targetSectionId,
              type: src.type,
              prompt: src.prompt,
              topic: src.topic,
              optionsJson: src.optionsJson,
              correctAnswerJson: src.correctAnswerJson,
              explanation: src.explanation,
              marks: src.marks,
              negativeMarks: src.negativeMarks,
              partialMarking: src.partialMarking,
              minChars: src.minChars,
              maxChars: src.maxChars,
              maxWords: src.maxWords,
              order: nextOrder++,
            },
          })
        )
      );
      await recalcTemplateMarks(templateId, user.organizationId);
      return json({ ok: true, count: created.length }, 201);
    }

    // 4. Bulk CSV import
    if (body.action === "bulk_import") {
      const rows = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]) : [];
      if (rows.length === 0) throw new ApiError(400, "No questions provided for import");
      const targetSectionId = str(body.sectionId).trim() || null;
      let nextOrder = (await db.assessmentQuestion.count({ where: { templateId } })) + 1;

      const toCreate = rows.map((row, i) => {
        const prompt = str(row.prompt).trim();
        if (!prompt) throw new ApiError(400, `Row ${i + 1}: prompt is required`);
        const rawType = str(row.type).trim().toLowerCase() || "mcq_single";
        const type = ALLOWED_TYPES.has(rawType) ? rawType : "mcq_single";
        const options = Array.isArray(row.options)
          ? row.options.map((x) => String(x).trim()).filter(Boolean)
          : str(row.options).split("|").map((s) => s.trim()).filter(Boolean);
        const correctAnswers = Array.isArray(row.correctAnswers)
          ? row.correctAnswers.map((x) => String(x).trim()).filter(Boolean)
          : str(row.correctAnswers).split("|").map((s) => s.trim()).filter(Boolean);
        validateObjective(type, options, correctAnswers);
        return {
          templateId,
          sectionId: targetSectionId,
          type,
          prompt,
          topic: str(row.topic).trim() || "General",
          optionsJson: JSON.stringify(type === "descriptive" ? [] : options),
          correctAnswerJson: JSON.stringify(type === "descriptive" ? [] : correctAnswers),
          explanation: str(row.explanation).trim(),
          marks: Math.max(0.5, num(row.marks, 1)),
          negativeMarks: Math.max(0, num(row.negativeMarks, tpl.negativeMarkingEnabled ? tpl.negativeMarkValue : 0)),
          partialMarking: Boolean(row.partialMarking),
          minChars: Math.max(0, num(row.minChars, 0)),
          maxChars: Math.max(50, num(row.maxChars, 5000)),
          maxWords: Math.max(10, num(row.maxWords, 500)),
          order: nextOrder++,
        };
      });

      await db.$transaction(toCreate.map((data) => db.assessmentQuestion.create({ data })));
      await recalcTemplateMarks(templateId, user.organizationId);
      return json({ ok: true, count: toCreate.length }, 201);
    }

    // 5. Create single question
    const prompt = str(body.prompt).trim();
    if (!prompt) throw new ApiError(400, "Question text is required");
    const rawType = str(body.type) || "mcq_single";
    const type = ALLOWED_TYPES.has(rawType) ? rawType : "mcq_single";
    const options = Array.isArray(body.options) ? body.options.map((x) => String(x).trim()).filter(Boolean) : [];
    const correctAnswers = Array.isArray(body.correctAnswers) ? body.correctAnswers.map((x) => String(x).trim()).filter(Boolean) : [];
    validateObjective(type, options, correctAnswers);

    const count = await db.assessmentQuestion.count({ where: { templateId } });
    const q = await db.assessmentQuestion.create({
      data: {
        templateId,
        sectionId: str(body.sectionId).trim() || null,
        type,
        prompt,
        topic: str(body.topic).trim() || "General",
        optionsJson: JSON.stringify(type === "descriptive" ? [] : options),
        correctAnswerJson: JSON.stringify(type === "descriptive" ? [] : correctAnswers),
        explanation: str(body.explanation).trim(),
        marks: Math.max(0.5, num(body.marks, 1)),
        negativeMarks: Math.max(0, num(body.negativeMarks, tpl.negativeMarkingEnabled ? tpl.negativeMarkValue : 0)),
        partialMarking: Boolean(body.partialMarking),
        minChars: Math.max(0, num(body.minChars, 0)),
        maxChars: Math.max(50, num(body.maxChars, 5000)),
        maxWords: Math.max(10, num(body.maxWords, 500)),
        order: count + 1,
      },
    });
    await recalcTemplateMarks(templateId, user.organizationId);
    return json(q, 201);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const body = await readJson(req);

    // 1. Update section
    if (body.kind === "section") {
      const id = str(body.id);
      const existing = await db.assessmentSection.findUnique({
        where: { id },
        include: { template: { select: { organizationId: true } } },
      });
      if (!existing || existing.template.organizationId !== user.organizationId) {
        throw new ApiError(404, "Section not found");
      }
      const updated = await db.assessmentSection.update({
        where: { id },
        data: {
          title: body.title !== undefined ? str(body.title).trim() || existing.title : existing.title,
          description: body.description !== undefined ? str(body.description).trim() : existing.description,
        },
      });
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json(updated);
    }

    // 2. Reorder sections (org-verified)
    if (body.action === "reorder_sections" && Array.isArray(body.orderedIds)) {
      const ids = body.orderedIds.map(String);
      const valid = await db.assessmentSection.findMany({
        where: { id: { in: ids }, template: { organizationId: user.organizationId } },
        select: { id: true },
      });
      const validSet = new Set(valid.map((s) => s.id));
      await db.$transaction(
        ids
          .filter((id) => validSet.has(id))
          .map((id, idx) => db.assessmentSection.update({ where: { id }, data: { order: idx + 1 } }))
      );
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json({ ok: true });
    }

    // 3. Reorder questions (org-verified)
    if (body.action === "reorder" && Array.isArray(body.orderedIds)) {
      const ids = body.orderedIds.map(String);
      const valid = await db.assessmentQuestion.findMany({
        where: { id: { in: ids }, template: { organizationId: user.organizationId } },
        select: { id: true },
      });
      const validSet = new Set(valid.map((q) => q.id));
      await db.$transaction(
        ids
          .filter((id) => validSet.has(id))
          .map((id, idx) => db.assessmentQuestion.update({ where: { id }, data: { order: idx + 1 } }))
      );
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json({ ok: true });
    }

    // 4. Full update of question
    const id = str(body.id);
    const existing = await db.assessmentQuestion.findUnique({
      where: { id },
      include: { template: { select: { organizationId: true, id: true } } },
    });
    if (!existing || existing.template.organizationId !== user.organizationId) {
      throw new ApiError(404, "Question not found");
    }

    const nextType = body.type !== undefined && ALLOWED_TYPES.has(str(body.type)) ? str(body.type) : existing.type;
    const nextOptions = Array.isArray(body.options)
      ? body.options.map((x) => String(x).trim()).filter(Boolean)
      : JSON.parse(existing.optionsJson || "[]");
    const nextCorrect = Array.isArray(body.correctAnswers)
      ? body.correctAnswers.map((x) => String(x).trim()).filter(Boolean)
      : JSON.parse(existing.correctAnswerJson || "[]");

    if (body.options !== undefined || body.correctAnswers !== undefined || body.type !== undefined) {
      validateObjective(nextType, nextOptions, nextCorrect);
    }

    const updated = await db.assessmentQuestion.update({
      where: { id },
      data: {
        sectionId: body.sectionId !== undefined ? (str(body.sectionId).trim() || null) : existing.sectionId,
        type: nextType,
        prompt: body.prompt !== undefined ? str(body.prompt).trim() || existing.prompt : existing.prompt,
        topic: body.topic !== undefined ? str(body.topic).trim() || "General" : existing.topic,
        marks: body.marks !== undefined ? Math.max(0.5, num(body.marks, existing.marks)) : existing.marks,
        negativeMarks: body.negativeMarks !== undefined ? Math.max(0, num(body.negativeMarks, 0)) : existing.negativeMarks,
        partialMarking: typeof body.partialMarking === "boolean" ? body.partialMarking : existing.partialMarking,
        optionsJson: JSON.stringify(nextType === "descriptive" ? [] : nextOptions),
        correctAnswerJson: JSON.stringify(nextType === "descriptive" ? [] : nextCorrect),
        explanation: body.explanation !== undefined ? str(body.explanation).trim() : existing.explanation,
        minChars: body.minChars !== undefined ? Math.max(0, num(body.minChars, 0)) : existing.minChars,
        maxChars: body.maxChars !== undefined ? Math.max(50, num(body.maxChars, 5000)) : existing.maxChars,
        maxWords: body.maxWords !== undefined ? Math.max(10, num(body.maxWords, 500)) : existing.maxWords,
      },
    });
    await recalcTemplateMarks(existing.template.id, user.organizationId);
    return json(updated);
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "delete");
    const sp = new URL(req.url).searchParams;
    const kind = sp.get("kind") || "question";
    const id = sp.get("id") || "";

    // Delete section (reassign questions safely to remaining first section)
    if (kind === "section") {
      const existing = await db.assessmentSection.findUnique({
        where: { id },
        include: { template: { select: { organizationId: true, id: true } } },
      });
      if (!existing || existing.template.organizationId !== user.organizationId) {
        throw new ApiError(404, "Section not found");
      }
      const fallback = await db.assessmentSection.findFirst({
        where: { templateId: existing.template.id, id: { not: id } },
        orderBy: { order: "asc" },
      });
      await db.$transaction([
        db.assessmentQuestion.updateMany({ where: { sectionId: id }, data: { sectionId: fallback?.id || null } }),
        db.assessmentSection.delete({ where: { id } }),
      ]);
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json({ ok: true });
    }

    // Delete question
    const existing = await db.assessmentQuestion.findUnique({
      where: { id },
      include: { template: { select: { organizationId: true, id: true } } },
    });
    if (!existing || existing.template.organizationId !== user.organizationId) {
      throw new ApiError(404, "Question not found");
    }
    await db.assessmentQuestion.delete({ where: { id } });
    await recalcTemplateMarks(existing.template.id, user.organizationId);
    return json({ ok: true });
  });
