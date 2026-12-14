import crypto from "node:crypto";

const SCRYPT_KEY_LEN = 64;

/**
 * Hashes a plaintext password using Node scrypt and a random 16-byte salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEY_LEN)
    .toString("hex");
  return `${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored `salt:hash` scrypt value.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  const expectedBuf = Buffer.from(hashHex, "hex");
  const actualBuf = crypto.scryptSync(password, salt, SCRYPT_KEY_LEN);
  if (expectedBuf.length !== actualBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
