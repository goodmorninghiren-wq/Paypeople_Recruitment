// paypeople recruitment — File storage abstraction
// Auto-selects Supabase Storage (private bucket) when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set.
// Falls back to LocalStorage (./uploads) for offline/local-only development.

import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

export interface StorageDriver {
  /** Persist bytes and return the storage key. */
  save(scope: string, filename: string, data: Buffer): Promise<string>;
  /** Read bytes for a storage key. Returns null when not found. */
  read(key: string): Promise<Buffer | null>;
  /** Delete a stored object. Safe to call for missing keys. */
  delete(key: string): Promise<void>;
  /** Normalize an original filename into a safe object/file name. */
  sanitize(filename: string): string;
}

function sanitizeName(filename: string): string {
  return (
    filename
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(-80) || "file"
  );
}

function guessContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".pdf") return "application/pdf";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".doc") return "application/msword";
  if (ext === ".docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (ext === ".xls") return "application/vnd.ms-excel";
  if (ext === ".xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (ext === ".csv") return "text/csv";
  return "application/octet-stream";
}

class SupabaseStorage implements StorageDriver {
  private baseUrl: string;
  private serviceKey: string;
  private bucket: string;

  constructor(url: string, serviceKey: string, bucket: string) {
    this.baseUrl = url.replace(/\/+$/, "");
    this.serviceKey = serviceKey;
    this.bucket = bucket;
  }

  sanitize(filename: string): string {
    return sanitizeName(filename);
  }

  private headers(extra?: Record<string, string>) {
    return {
      Authorization: `Bearer ${this.serviceKey}`,
      apikey: this.serviceKey,
      ...extra,
    };
  }

  private encodeKey(key: string): string {
    return key
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
  }

  async save(scope: string, filename: string, data: Buffer): Promise<string> {
    const key = `${scope}/${randomUUID()}-${this.sanitize(filename)}`;
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${this.encodeKey(key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: this.headers({
        "Content-Type": guessContentType(filename),
        "x-upsert": "true",
      }),
      body: new Uint8Array(data),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Supabase Storage upload failed (${res.status}): ${errText}`);
    }
    return key;
  }

  async read(key: string): Promise<Buffer | null> {
    if (!key || key.includes("..")) return null;
    const url = `${this.baseUrl}/storage/v1/object/authenticated/${encodeURIComponent(this.bucket)}/${this.encodeKey(key)}`;
    const res = await fetch(url, {
      method: "GET",
      headers: this.headers(),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  }

  async delete(key: string): Promise<void> {
    if (!key || key.includes("..")) return;
    const url = `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}`;
    await fetch(url, {
      method: "DELETE",
      headers: this.headers({ "Content-Type": "application/json" }),
      body: JSON.stringify({ prefixes: [key] }),
    }).catch(() => {});
  }
}

class LocalStorage implements StorageDriver {
  constructor(private baseDir: string) {}

  sanitize(filename: string): string {
    return sanitizeName(filename);
  }

  async save(scope: string, filename: string, data: Buffer): Promise<string> {
    const key = `${scope}/${randomUUID()}-${this.sanitize(filename)}`;
    const abs = path.join(this.baseDir, key);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, data);
    return key;
  }

  async read(key: string): Promise<Buffer | null> {
    try {
      const abs = path.resolve(this.baseDir, key);
      if (!abs.startsWith(path.resolve(this.baseDir))) return null;
      return await fs.readFile(abs);
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      const abs = path.resolve(this.baseDir, key);
      if (!abs.startsWith(path.resolve(this.baseDir))) return;
      await fs.unlink(abs);
    } catch {
      // ignore missing files
    }
  }
}

let driver: StorageDriver | null = null;
let driverKey = "";

export function getStorage(): StorageDriver {
  const supaUrl = process.env.SUPABASE_URL || "";
  const supaService = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const supaBucket = process.env.SUPABASE_STORAGE_BUCKET || "paypeople-documents";
  const currentKey = supaUrl && supaService ? `supabase:${supaUrl}:${supaBucket}` : "local";

  if (!driver || driverKey !== currentKey) {
    driverKey = currentKey;
    driver =
      supaUrl && supaService
        ? new SupabaseStorage(supaUrl, supaService, supaBucket)
        : new LocalStorage(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));
  }
  return driver;
}
