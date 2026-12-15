import { createHmac } from "node:crypto";

// HMAC-SHA256 of a sender handle, so we can count and key people without storing who they are.
export function hashPerson(handle: string, secret: string): string {
  if (!secret) throw new Error("PERSON_HASH_SECRET is not set");
  return createHmac("sha256", secret).update(handle.trim().toLowerCase()).digest("hex");
}
