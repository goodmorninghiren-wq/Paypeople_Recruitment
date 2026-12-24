import { db } from "@/lib/db";
import { auditLog, handle, json, readJson, requireAuth, requirePermission, str, num, ApiError } from "@/lib/api";
import { cachedJsonResponse, invalidateOrgCache } from "@/lib/cache";

export const GET = async (req: Request) =>
  handle(async () => {
    const user = await requireAuth(req);
    return cachedJsonResponse(`org:${user.organizationId}:assessment_templates:all`, 45, async () => {
      return db.assessmentTemplate.findMany({
        where: { organizationId: user.organizationId },
        include: {
          sections: { orderBy: { order: "asc" } },
          questions: { orderBy: { order: "asc" } },
          _count: { select: { assignments: true } },
        },
        orderBy: { createdAt: "desc" },
      });
    });
  });

export const POST = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "create");
    const body = await readJson(req);

    // Duplicate existing template (with all sections & questions)
    if (body.action === "duplicate") {
      const sourceId = str(body.sourceId);
      const src = await db.assessmentTemplate.findFirst({
        where: { id: sourceId, organizationId: user.organizationId },
        include: {
          sections: { orderBy: { order: "asc" } },
          questions: { orderBy: { order: "asc" } },
        },
      });
      if (!src) throw new ApiError(404, "Source template not found");

      const copy = await db.$transaction(async (tx) => {
        const created = await tx.assessmentTemplate.create({
          data: {
            organizationId: user.organizationId,
            name: str(body.name).trim() || `${src.name} (Copy)`,
            description: src.description,
            jobId: src.jobId,
            department: src.department,
            instructions: src.instructions,
            totalMarks: src.totalMarks,
            passingMarks: src.passingMarks,
            durationMinutes: src.durationMinutes,
            randomiseQuestions: src.randomiseQuestions,
            allowNavigation: src.allowNavigation,
            negativeMarkingEnabled: src.negativeMarkingEnabled,
            negativeMarkValue: src.negativeMarkValue,
            resultVisibility: src.resultVisibility,
            showFeedbackAfterSubmit: src.showFeedbackAfterSubmit,
            status: "Draft",
            version: 1,
            createdByName: user.name,
          },
        });

        const sectionIdMap = new Map<string, string>();
        for (const s of src.sections) {
          const newSec = await tx.assessmentSection.create({
            data: { templateId: created.id, title: s.title, description: s.description, order: s.order },
          });
          sectionIdMap.set(s.id, newSec.id);
        }

        for (const q of src.questions) {
          await tx.assessmentQuestion.create({
            data: {
              templateId: created.id,
              sectionId: q.sectionId ? sectionIdMap.get(q.sectionId) || null : null,
              type: q.type,
              prompt: q.prompt,
              topic: q.topic,
              optionsJson: q.optionsJson,
              correctAnswerJson: q.correctAnswerJson,
              explanation: q.explanation,
              marks: q.marks,
              negativeMarks: q.negativeMarks,
              partialMarking: q.partialMarking,
              minChars: q.minChars,
              maxChars: q.maxChars,
              maxWords: q.maxWords,
              order: q.order,
            },
          });
        }

        return tx.assessmentTemplate.findUnique({
          where: { id: created.id },
          include: {
            sections: { orderBy: { order: "asc" } },
            questions: { orderBy: { order: "asc" } },
            _count: { select: { assignments: true } },
          },
        });
      });

      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "duplicate_assessment_template",
        entityType: "assessment_template",
        entityId: copy?.id || "",
        details: { sourceId, sourceName: src.name },
      });
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json(copy, 201);
    }

    const name = str(body.name).trim();
    if (!name) throw new ApiError(400, "Template name is required");

    const sectionTitle = str(body.defaultSectionTitle).trim() || "Section A — Core Assessment";
    const tpl = await db.assessmentTemplate.create({
      data: {
        organizationId: user.organizationId,
        name,
        description: str(body.description).trim(),
        jobId: str(body.jobId).trim() || null,
        department: str(body.department).trim(),
        instructions: str(body.instructions).trim(),
        passingMarks:
          body.passingMarks !== undefined && body.passingMarks !== "" && body.passingMarks !== null
            ? num(body.passingMarks, 0)
            : null,
        durationMinutes: Math.max(5, num(body.durationMinutes, 45)),
        randomiseQuestions: Boolean(body.randomiseQuestions),
        allowNavigation: body.allowNavigation !== false,
        negativeMarkingEnabled: Boolean(body.negativeMarkingEnabled),
        negativeMarkValue: Math.max(0, num(body.negativeMarkValue, 0.25)),
        resultVisibility: str(body.resultVisibility) || "after_evaluation",
        showFeedbackAfterSubmit: Boolean(body.showFeedbackAfterSubmit),
        status: str(body.status) || "Draft",
        createdByName: user.name,
        sections: { create: [{ title: sectionTitle, order: 1 }] },
      },
      include: {
        sections: { orderBy: { order: "asc" } },
        questions: { orderBy: { order: "asc" } },
        _count: { select: { assignments: true } },
      },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "create_assessment_template",
      entityType: "assessment_template",
      entityId: tpl.id,
      details: { name },
    });
    invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
    return json(tpl, 201);
  });

export const PUT = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "edit");
    const body = await readJson(req);
    const id = str(body.id);
    const existing = await db.assessmentTemplate.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!existing) throw new ApiError(404, "Template not found");

    // Quick status change without bumping content version
    if (body.action === "set_status") {
      const nextStatus = str(body.status);
      if (!["Draft", "Active", "Archived"].includes(nextStatus)) {
        throw new ApiError(400, "Invalid template status");
      }
      const updated = await db.assessmentTemplate.update({
        where: { id },
        data: { status: nextStatus },
        include: {
          sections: { orderBy: { order: "asc" } },
          questions: { orderBy: { order: "asc" } },
          _count: { select: { assignments: true } },
        },
      });
      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "status_assessment_template",
        entityType: "assessment_template",
        entityId: id,
        details: { from: existing.status, to: nextStatus },
      });
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json(updated);
    }

    const updated = await db.assessmentTemplate.update({
      where: { id },
      data: {
        name: body.name !== undefined ? str(body.name).trim() || existing.name : existing.name,
        description: body.description !== undefined ? str(body.description).trim() : existing.description,
        jobId: body.jobId !== undefined ? (str(body.jobId).trim() || null) : existing.jobId,
        department: body.department !== undefined ? str(body.department).trim() : existing.department,
        instructions: body.instructions !== undefined ? str(body.instructions).trim() : existing.instructions,
        durationMinutes:
          body.durationMinutes !== undefined ? Math.max(5, num(body.durationMinutes, existing.durationMinutes)) : existing.durationMinutes,
        passingMarks:
          body.passingMarks !== undefined
            ? body.passingMarks === "" || body.passingMarks === null
              ? null
              : Math.max(0, num(body.passingMarks, 0))
            : existing.passingMarks,
        randomiseQuestions: typeof body.randomiseQuestions === "boolean" ? body.randomiseQuestions : existing.randomiseQuestions,
        allowNavigation: typeof body.allowNavigation === "boolean" ? body.allowNavigation : existing.allowNavigation,
        negativeMarkingEnabled:
          typeof body.negativeMarkingEnabled === "boolean" ? body.negativeMarkingEnabled : existing.negativeMarkingEnabled,
        negativeMarkValue:
          body.negativeMarkValue !== undefined
            ? Math.max(0, num(body.negativeMarkValue, existing.negativeMarkValue))
            : existing.negativeMarkValue,
        resultVisibility: body.resultVisibility !== undefined ? str(body.resultVisibility) : existing.resultVisibility,
        showFeedbackAfterSubmit:
          typeof body.showFeedbackAfterSubmit === "boolean" ? body.showFeedbackAfterSubmit : existing.showFeedbackAfterSubmit,
        status: body.status !== undefined ? str(body.status) : existing.status,
        version: { increment: 1 },
      },
      include: {
        sections: { orderBy: { order: "asc" } },
        questions: { orderBy: { order: "asc" } },
        _count: { select: { assignments: true } },
      },
    });

    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "update_assessment_template",
      entityType: "assessment_template",
      entityId: id,
      details: { name: updated.name, version: updated.version },
    });
    invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
    return json(updated);
  });

export const DELETE = async (req: Request) =>
  handle(async () => {
    const user = await requirePermission(req, "delete");
    const id = new URL(req.url).searchParams.get("id") || "";
    const existing = await db.assessmentTemplate.findFirst({
      where: { id, organizationId: user.organizationId },
      include: { _count: { select: { assignments: true } } },
    });
    if (!existing) throw new ApiError(404, "Template not found");
    if (existing._count.assignments > 0) {
      await db.assessmentTemplate.update({ where: { id }, data: { status: "Archived" } });
      await auditLog({
        organizationId: user.organizationId,
        userId: user.id,
        userName: user.name,
        action: "archive_assessment_template",
        entityType: "assessment_template",
        entityId: id,
        details: { name: existing.name, reason: "Has existing assignments" },
      });
      invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
      return json({ ok: true, archived: true });
    }
    await db.assessmentTemplate.delete({ where: { id } });
    await auditLog({
      organizationId: user.organizationId,
      userId: user.id,
      userName: user.name,
      action: "delete_assessment_template",
      entityType: "assessment_template",
      entityId: id,
      details: { name: existing.name },
    });
    invalidateOrgCache(user.organizationId, ["assessment_templates", "assessment_assignments"]);
    return json({ ok: true, archived: false });
  });
