import crypto from "node:crypto";
import { decodeEncryptionKey32, env, EnvValidationError } from "@/lib/env";

const ENCRYPTED_PREFIX = "enc:v1:";

function getKeyBuffer(): Buffer {
  const key = decodeEncryptionKey32(env.TOKEN_ENCRYPTION_KEY);
  if (!key) {
    throw new EnvValidationError(
      "TOKEN_ENCRYPTION_KEY must be a 32-byte key (64 hex chars or base64)."
    );
  }
  return key;
}

/**
 * Encrypts a sensitive string (e.g. Tenant.waAccessToken) using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): string {
  const key = getKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts an AES-256-GCM encrypted secret stored with `enc:v1:` prefix.
 */
export function decryptSecret(storedValue: string): string {
  if (!storedValue.startsWith(ENCRYPTED_PREFIX)) {
    return storedValue;
  }

  const parts = storedValue.slice(ENCRYPTED_PREFIX.length).split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted secret format.");
  }

  const [ivHex, tagHex, dataHex] = parts;
  const key = getKeyBuffer();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
