import { randomBytes, createHash } from "crypto";

export function generateVerifier(len = 64) {
  // 43–128 chars recommended by RFC 7636
  return base64Url(randomBytes(len));
}

export function challengeFromVerifier(verifier: string) {
  const hash = createHash("sha256").update(verifier).digest();
  return base64Url(hash);
}

function base64Url(input: Buffer) {
  return input.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}