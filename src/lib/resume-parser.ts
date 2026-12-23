// OpenRecruitOS SaaS — Enhanced Resume Extraction (PDF / DOC / DOCX)
// AI-ready modular contract: extracts structured candidate details for recruiter verification.
// Never makes automatic hiring decisions.

import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";

export interface ParsedResume {
  name: string;
  email: string;
  phone: string;
  skills: string;
  experience: string;
  totalExperience: string;
  education: string;
  currentOrg: string;
  currentDesignation: string;
  previousEmployment: string;
  certifications: string;
  professionalQualifications: string;
}

export interface ResumeParser {
  extractText(buffer: Buffer, filename: string): Promise<string>;
  parse(text: string): ParsedResume;
}

const KNOWN_SKILLS = [
  "Tally Prime", "Tally ERP", "Tally", "Zoho Books", "QuickBooks", "Busy", "SAP FICO", "Winman",
  "CompuTax", "Statutory Audit", "Internal Audit", "Tax Audit", "Concurrent Audit", "Stock Audit",
  "Ind AS", "CARO", "Form 3CD", "GST", "GSTR-1", "GSTR-3B", "GSTR-9", "GSTR-9C", "E-Invoicing",
  "Direct Tax", "Indirect Tax", "Income Tax", "TDS", "TCS", "Transfer Pricing", "ROC", "MCA",
  "XBRL", "Balance Sheet Finalisation", "Financial Reporting", "Financial Modelling", "MIS Reporting",
  "Bank Reconciliation", "Payroll Compliance", "PF", "ESIC", "FEMA", "Project Finance",
  "Excel", "Advanced Excel", "Power BI", "SQL", "Audit", "Taxation", "Accounting", "IFRS",
  "Company Law", "Litigation", "Notice Drafting", "Scrutiny Assessment", "Virtual CFO",
];

const CERT_KEYWORDS = [
  "ICAI", "Chartered Accountant", "CA Final", "CA Inter", "DISA", "FAF D", "FAFD", "CS", "CMA",
  "CPA", "ACCA", "CFA", "DipIFR", "IFRS", "Concurrent Audit", "GST Certification", "Forensic Audit",
  "Registered Valuer", "Insolvency Professional", "LLB", "M.Com",
];

async function extractPdf(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return result.text || "";
  } finally {
    await parser.destroy();
  }
}

async function extractDocx(buffer: Buffer): Promise<string> {
  const { value } = await mammoth.extractRawText({ buffer });
  return value || "";
}

async function extractDoc(buffer: Buffer): Promise<string> {
  const WordExtractor = (await import("word-extractor")).default;
  const extractor = new WordExtractor();
  const doc = await extractor.extract(buffer);
  return doc.getBody() || "";
}

function extractName(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 8);
  for (const line of lines) {
    if (line.includes("@") || /\d{5,}/.test(line) || /http|linkedin|github|resume|curriculum/i.test(line)) continue;
    if (line.length >= 3 && line.length <= 48 && /^[A-Za-z][A-Za-z .'-]+$/.test(line)) {
      return line;
    }
  }
  return "";
}

function extractEmail(text: string): string {
  const m = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return m ? m[0].toLowerCase() : "";
}

function extractPhone(text: string): string {
  const m = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/);
  if (!m) return "";
  const digits = m[0].replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? m[0].trim() : "";
}

function extractSkills(text: string): string {
  const lower = text.toLowerCase();
  const found = KNOWN_SKILLS.filter((skill) => {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower);
  });
  return found.slice(0, 20).join(", ");
}

function extractExperience(text: string): string {
  const m = text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience/i)
    || text.match(/experience\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)/i);
  if (m) return `${m[1]} years`;
  const range = text.match(/\b(20\d{2})\s*[-–—]\s*(present|current|20\d{2})\b/gi);
  if (range && range.length > 0) {
    const years = range
      .map((r) => parseInt(r.slice(0, 4), 10))
      .filter((y) => y >= 1990 && y <= new Date().getFullYear());
    if (years.length) {
      const diff = Math.max(1, new Date().getFullYear() - Math.min(...years));
      return `${diff} years`;
    }
  }
  return "";
}

function extractEducation(text: string): string {
  const m = text.match(
    /(?:B\.?\s?Tech|M\.?\s?Tech|B\.?\s?E\.?|M\.?\s?E\.?|B\.?\s?Sc\.?|M\.?\s?Sc\.?|BCA|MCA|BBA|MBA|B\.?\s?Com|M\.?\s?Com|B\.?\s?Des|M\.?\s?Des|Ph\.?\s?D|Bachelor(?:'s)?|Master(?:'s)?)[^\n\r]{0,90}/i
  );
  return m ? m[0].trim().replace(/\s+/g, " ") : "";
}

function extractCurrentRoleAndOrg(text: string): { currentDesignation: string; currentOrg: string; previousEmployment: string } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const expIdx = lines.findIndex((l) => /^(work\s+)?experience|employment(\s+history)?|career\s+history/i.test(l));
  const slice = expIdx >= 0 ? lines.slice(expIdx + 1, expIdx + 12) : lines.slice(0, 15);
  let currentDesignation = "";
  let currentOrg = "";
  const prevLines: string[] = [];

  for (const line of slice) {
    const roleMatch = line.match(
      /^([A-Za-z0-9 /&().-]{3,50})\s+(?:at|@|\||[-–—])\s+([A-Za-z0-9 &.,'-]{2,50})/i
    );
    if (roleMatch && /(ca|accountant|audit|tax|article|manager|lead|partner|executive|consultant|director|specialist|associate|analyst|officer|assistant|trainee|compliance|finance|cfo)/i.test(roleMatch[1])) {
      if (!currentDesignation) {
        currentDesignation = roleMatch[1].trim();
        currentOrg = roleMatch[2].trim();
      } else {
        prevLines.push(`${roleMatch[1].trim()} — ${roleMatch[2].trim()}`);
      }
    }
  }
  return { currentDesignation, currentOrg, previousEmployment: prevLines.slice(0, 4).join("; ") };
}

function extractCertifications(text: string): string {
  const hits: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean || clean.length > 100) continue;
    if (CERT_KEYWORDS.some((kw) => clean.toLowerCase().includes(kw.toLowerCase()))) {
      hits.push(clean);
    }
  }
  return [...new Set(hits)].slice(0, 6).join("; ");
}

function extractProfessionalQualifications(text: string): string {
  const m = text.match(/\b(CA|Chartered Accountant|CS|Company Secretary|CMA|CFA|CPA|LLB|LLM|MBBS|MD|PMP|ACCA)\b/g);
  return m ? [...new Set(m)].join(", ") : "";
}

export class EnhancedResumeParser implements ResumeParser {
  async extractText(buffer: Buffer, filename: string): Promise<string> {
    const ext = filename.toLowerCase().split(".").pop() || "";
    if (ext === "pdf") return extractPdf(buffer);
    if (ext === "docx") return extractDocx(buffer);
    if (ext === "doc") return extractDoc(buffer);
    return buffer.toString("utf8");
  }

  parse(text: string): ParsedResume {
    const clean = text.replace(/--\s*\d+\s*of\s*\d+\s*--/gi, " ");
    const exp = extractExperience(clean);
    const { currentDesignation, currentOrg, previousEmployment } = extractCurrentRoleAndOrg(clean);
    return {
      name: extractName(clean),
      email: extractEmail(clean),
      phone: extractPhone(clean),
      skills: extractSkills(clean),
      experience: exp,
      totalExperience: exp,
      education: extractEducation(clean),
      currentOrg,
      currentDesignation,
      previousEmployment,
      certifications: extractCertifications(clean),
      professionalQualifications: extractProfessionalQualifications(clean),
    };
  }
}

let parser: ResumeParser | null = null;
export function getResumeParser(): ResumeParser {
  if (!parser) parser = new EnhancedResumeParser();
  return parser;
}
