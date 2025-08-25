import { randomBytes, createHash } from "crypto";

export function generateVerifier(len = 64) {
  return base64Url(randomBytes(len)); // 43–128 chars
}

export function challengeFromVerifier(verifier: string) {
  const hash = createHash("sha256").update(verifier).digest();
  return base64Url(hash); // BASE64URL(SHA256(verifier))
}

function base64Url(buf: Buffer) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
