"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateVerifier = generateVerifier;
exports.challengeFromVerifier = challengeFromVerifier;
const crypto_1 = require("crypto");
function generateVerifier(len = 64) {
    return base64Url((0, crypto_1.randomBytes)(len)); // 43–128 chars
}
function challengeFromVerifier(verifier) {
    const hash = (0, crypto_1.createHash)("sha256").update(verifier).digest();
    return base64Url(hash); // BASE64URL(SHA256(verifier))
}
function base64Url(buf) {
    return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
