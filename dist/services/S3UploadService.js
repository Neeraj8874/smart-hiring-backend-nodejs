"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadToS3 = void 0;
// utils/s3Uploader.ts
const client_s3_1 = require("@aws-sdk/client-s3");
const uuid_1 = require("uuid");
const path_1 = __importDefault(require("path"));
const mime_types_1 = __importDefault(require("mime-types"));
const s3 = new client_s3_1.S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
});
/**
 * Uploads a file to S3 and returns its public URL
 */
const uploadToS3 = async ({ buffer, keyPrefix, fileName, bucket = process.env.AWS_S3_BUCKET, }) => {
    const finalFileName = fileName || `${(0, uuid_1.v4)()}.pdf`;
    const key = path_1.default.join(keyPrefix, finalFileName);
    const contentType = mime_types_1.default.lookup(finalFileName) || 'application/octet-stream';
    const command = new client_s3_1.PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
    });
    await s3.send(command);
    const url = `https://${bucket}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
    return { url, key };
};
exports.uploadToS3 = uploadToS3;
