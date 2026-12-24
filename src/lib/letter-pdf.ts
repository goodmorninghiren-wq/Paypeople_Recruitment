// paypeople recruitment — Zero-Dependency Executive A4 PDF Letter Generator
// Generates valid PDF 1.4 documents for Offer Letters & Joining Confirmation Letters
// without native binaries or headless browsers (works cleanly on Windows, Bun & Vercel).

function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "*")
    .replace(/\u20B9/g, "Rs. ")
    .replace(/\t/g, "  ")
    // Strip HTML tags gracefully in case rich HTML was entered in a template
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
    .replace(/<li>/gi, "  * ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Keep printable ASCII so WinAnsi Type1 Helvetica renders cleanly without tofu glyphs
    .replace(/[^\x20-\x7E\n]/g, " ");
}

function pdfEsc(str: string): string {
  return str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text);
  const out: string[] = [];
  for (const rawLine of clean.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      out.push("");
      continue;
    }
    const words = line.split(/\s+/);
    let current = "";
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += " " + w;
      } else {
        out.push(current);
        current = w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export type LetterPdfInput = {
  kind: "Offer Letter" | "Joining Confirmation Letter";
  organizationName: string;
  organizationSub?: string;
  referenceNo: string;
  issueDate: string;
  candidateName: string;
  candidateEmail?: string;
  designation: string;
  department?: string;
  location?: string;
  summaryRows: { label: string; value: string }[];
  letterBody: string;
  employmentTerms?: string;
  footerNote?: string;
};

/** Generates an A4 multi-page PDF Buffer ready for download or email attachment. */
export function buildExecutiveLetterPdf(input: LetterPdfInput): Buffer {
  const PAGE_W = 595.28; // A4 width pt
  const PAGE_H = 841.89; // A4 height pt
  const MARGIN_X = 48;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = PAGE_H;

  const pushText = (font: "F1" | "F2", size: number, x: number, yPos: number, text: string, rgb = "0.09 0.12 0.18") => {
    const safe = pdfEsc(sanitizePdfText(text).replace(/\n/g, " "));
    cmds.push(`BT /${font} ${size} Tf ${rgb} rg ${x.toFixed(2)} ${yPos.toFixed(2)} Td (${safe}) Tj ET`);
  };

  const drawRect = (x: number, yPos: number, w: number, h: number, fillRgb: string, strokeRgb?: string) => {
    cmds.push(`q ${fillRgb} rg ${x.toFixed(2)} ${yPos.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${strokeRgb ? `${strokeRgb} RG 0.7 w B` : "f"} Q`);
  };

  const startFirstPage = () => {
    cmds = [];
    // Navy letterhead bar (#001f5b)
    drawRect(0, PAGE_H - 86, PAGE_W, 86, "0 0.122 0.357");
    // Sky blue accent stripe (#06a2f5)
    drawRect(0, PAGE_H - 90, PAGE_W, 4, "0.024 0.635 0.961");

    pushText("F2", 18, MARGIN_X, PAGE_H - 38, input.organizationName, "1 1 1");
    pushText("F1", 9.5, MARGIN_X, PAGE_H - 54, input.organizationSub || "Recruitment & Talent Management", "0.75 0.88 0.98");
    pushText("F2", 12, PAGE_W - MARGIN_X - 170, PAGE_H - 42, input.kind.toUpperCase(), "1 1 1");
    pushText("F1", 8.5, PAGE_W - MARGIN_X - 170, PAGE_H - 56, `Ref: ${input.referenceNo}`, "0.75 0.88 0.98");

    y = PAGE_H - 116;

    // Metadata & Recipient row
    pushText("F2", 10, MARGIN_X, y, `To: ${input.candidateName}`, "0.06 0.09 0.16");
    pushText("F1", 9, PAGE_W - MARGIN_X - 140, y, `Date: ${input.issueDate}`, "0.35 0.42 0.52");
    y -= 14;
    if (input.candidateEmail) {
      pushText("F1", 9, MARGIN_X, y, `Email: ${input.candidateEmail}`, "0.35 0.42 0.52");
      y -= 13;
    }
    if (input.department || input.location) {
      pushText(
        "F1",
        9,
        MARGIN_X,
        y,
        `Position: ${input.designation}${input.department ? `  |  Dept: ${input.department}` : ""}${input.location ? `  |  Location: ${input.location}` : ""}`,
        "0.35 0.42 0.52"
      );
      y -= 14;
    }
    y -= 6;

    // Key Summary Card
    const validRows = input.summaryRows.filter((r) => r.value.trim().length > 0);
    if (validRows.length > 0) {
      const boxH = 24 + validRows.length * 15;
      drawRect(MARGIN_X, y - boxH, CONTENT_W, boxH, "0.97 0.98 0.99", "0.82 0.86 0.91");
      pushText("F2", 9, MARGIN_X + 12, y - 16, "KEY APPOINTMENT TERMS", "0 0.122 0.357");
      let ry = y - 32;
      for (const row of validRows) {
        pushText("F2", 9, MARGIN_X + 12, ry, `${row.label}:`, "0.28 0.33 0.41");
        pushText("F1", 9, MARGIN_X + 165, ry, row.value, "0.06 0.09 0.16");
        ry -= 15;
      }
      y -= boxH + 18;
    }
  };

  const newContinuationPage = () => {
    pages.push(cmds);
    cmds = [];
    drawRect(0, PAGE_H - 42, PAGE_W, 42, "0 0.122 0.357");
    drawRect(0, PAGE_H - 45, PAGE_W, 3, "0.024 0.635 0.961");
    pushText("F2", 10, MARGIN_X, PAGE_H - 26, `${input.organizationName}  -  ${input.kind}`, "1 1 1");
    pushText("F1", 8.5, PAGE_W - MARGIN_X - 140, PAGE_H - 26, `Ref: ${input.referenceNo}`, "0.75 0.88 0.98");
    y = PAGE_H - 72;
  };

  startFirstPage();

  const bodyLines = wrapText(input.letterBody, 88);
  for (const line of bodyLines) {
    if (y < 78) newContinuationPage();
    if (!line) {
      y -= 9;
    } else {
      pushText("F1", 10, MARGIN_X, y, line, "0.12 0.16 0.23");
      y -= 14.5;
    }
  }

  if (input.employmentTerms?.trim()) {
    y -= 10;
    if (y < 110) newContinuationPage();
    pushText("F2", 10, MARGIN_X, y, "Terms & Conditions", "0 0.122 0.357");
    y -= 15;
    for (const line of wrapText(input.employmentTerms, 88)) {
      if (y < 78) newContinuationPage();
      if (!line) {
        y -= 8;
      } else {
        pushText("F1", 9.5, MARGIN_X, y, line, "0.22 0.27 0.35");
        y -= 13.5;
      }
    }
  }

  // Acceptance & Signature Block
  if (y < 125) newContinuationPage();
  y -= 18;
  drawRect(MARGIN_X, y - 64, CONTENT_W, 64, "0.98 0.99 1.0", "0.85 0.88 0.93");
  pushText("F2", 9, MARGIN_X + 12, y - 16, "Authorized Signatory", "0 0.122 0.357");
  pushText("F1", 9, MARGIN_X + 12, y - 34, input.organizationName, "0.25 0.30 0.38");
  pushText("F1", 8, MARGIN_X + 12, y - 50, "HR / Recruitment Office", "0.45 0.50 0.58");

  pushText("F2", 9, MARGIN_X + CONTENT_W / 2 + 12, y - 16, "Candidate Acceptance", "0 0.122 0.357");
  pushText("F1", 9, MARGIN_X + CONTENT_W / 2 + 12, y - 34, `Name: ${input.candidateName}`, "0.25 0.30 0.38");
  pushText("F1", 8, MARGIN_X + CONTENT_W / 2 + 12, y - 50, "Signature & Date: _______________________", "0.45 0.50 0.58");

  pages.push(cmds);

  // Build PDF object graph (1=Catalog, 2=Pages, 3=Helvetica, 4=Helvetica-Bold, then pairs of Page+Content)
  const objects: string[] = [];
  const totalPages = pages.length;
  const pageObjNums: number[] = [];

  for (let i = 0; i < totalPages; i++) {
    const pNum = 5 + i * 2;
    pageObjNums.push(pNum);
  }

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`);
  objects.push(`3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`);
  objects.push(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`);

  pages.forEach((pageCmds, i) => {
    const pageNum = i + 1;
    const footer = input.footerNote || `Generated by paypeople recruitment (${input.organizationName})  |  Page ${pageNum} of ${totalPages}`;
    const withFooter = [
      ...pageCmds,
      `BT /F1 8 Tf 0.5 0.55 0.62 rg ${MARGIN_X.toFixed(2)} 28.00 Td (${pdfEsc(sanitizePdfText(footer))}) Tj ET`,
    ].join("\n");
    const len = Buffer.byteLength(withFooter, "latin1");
    const pObj = 5 + i * 2;
    const cObj = pObj + 1;

    objects.push(
      `${pObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cObj} 0 R >>\nendobj\n`
    );
    objects.push(`${cObj} 0 obj\n<< /Length ${len} >>\nstream\n${withFooter}\nendstream\nendobj\n`);
  });

  // Assemble PDF + byte-exact xref table
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += `0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "latin1");
}
