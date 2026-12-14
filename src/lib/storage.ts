import fs from "node:fs/promises";
import path from "node:path";
import { DocumentType } from "@prisma/client";
import { env } from "@/lib/env";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function getStorageRoot(): string {
  return path.resolve(env.STORAGE_DIR);
}

/**
 * Resolves a relative file path inside STORAGE_DIR and guards against path traversal.
 */
function resolveSafeStoragePath(relativeFilePath: string): string {
  const rootDir = getStorageRoot();
  const resolved = path.resolve(rootDir, relativeFilePath);
  if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) {
    throw new Error("Invalid storage path: directory traversal blocked.");
  }
  return resolved;
}

function sanitizeSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9_-]/g, "_");
}

/**
 * Persists an uploaded applicant document inside STORAGE_DIR and returns its relative file path.
 */
export async function saveApplicantDocument(params: {
  tenantId: string;
  candidateId: string;
  documentType: DocumentType;
  buffer: Buffer;
  mimeType: string;
}): Promise<{ filePath: string; fileSize: number }> {
  const ext = MIME_TO_EXT[params.mimeType.toLowerCase()];
  if (!ext) {
    throw new Error(`Unsupported document MIME type: ${params.mimeType}`);
  }

  const relativeDir = path.join(
    sanitizeSegment(params.tenantId),
    sanitizeSegment(params.candidateId)
  );
  const fileName = `${params.documentType.toLowerCase()}-${Date.now()}.${ext}`;
  const relativeFilePath = path.join(relativeDir, fileName);
  const absoluteFilePath = resolveSafeStoragePath(relativeFilePath);

  await fs.mkdir(path.dirname(absoluteFilePath), { recursive: true });
  await fs.writeFile(absoluteFilePath, params.buffer);

  return {
    filePath: relativeFilePath,
    fileSize: params.buffer.byteLength,
  };
}

/**
 * Reads a stored applicant document from STORAGE_DIR safely.
 */
export async function readStoredDocument(
  relativeFilePath: string
): Promise<Buffer> {
  const absoluteFilePath = resolveSafeStoragePath(relativeFilePath);
  return fs.readFile(absoluteFilePath);
}
