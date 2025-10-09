"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteByPrefixFromS3 = exports.deleteMultipleFromS3 = exports.deleteFromS3 = exports.uploadToS3 = void 0;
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
/**
 * Delete a single file from S3
 */
const deleteFromS3 = async (key, bucket = process.env.AWS_S3_BUCKET) => {
    const command = new client_s3_1.DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
    });
    await s3.send(command);
};
exports.deleteFromS3 = deleteFromS3;
/**
 * Delete multiple files from S3 by their keys
 */
const deleteMultipleFromS3 = async (keys, bucket = process.env.AWS_S3_BUCKET) => {
    if (keys.length === 0) {
        return { deletedCount: 0, errors: [] };
    }
    // S3 allows max 1000 objects per delete request
    const chunkSize = 1000;
    const chunks = [];
    for (let i = 0; i < keys.length; i += chunkSize) {
        chunks.push(keys.slice(i, i + chunkSize));
    }
    let deletedCount = 0;
    const errors = [];
    for (const chunk of chunks) {
        try {
            const command = new client_s3_1.DeleteObjectsCommand({
                Bucket: bucket,
                Delete: {
                    Objects: chunk.map((key) => ({ Key: key })),
                    Quiet: false,
                },
            });
            const response = await s3.send(command);
            deletedCount += response.Deleted?.length || 0;
            if (response.Errors && response.Errors.length > 0) {
                errors.push(...response.Errors);
            }
        }
        catch (error) {
            errors.push({ chunk, error });
        }
    }
    return { deletedCount, errors };
};
exports.deleteMultipleFromS3 = deleteMultipleFromS3;
/**
 * Delete all files with a specific prefix from S3
 */
const deleteByPrefixFromS3 = async (prefix, bucket = process.env.AWS_S3_BUCKET) => {
    const keys = [];
    let continuationToken;
    // List all objects with the given prefix
    do {
        const listCommand = new client_s3_1.ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ContinuationToken: continuationToken,
        });
        const listResponse = await s3.send(listCommand);
        if (listResponse.Contents) {
            keys.push(...listResponse.Contents.map((obj) => obj.Key).filter(Boolean));
        }
        continuationToken = listResponse.NextContinuationToken;
    } while (continuationToken);
    // Delete all found objects
    return (0, exports.deleteMultipleFromS3)(keys, bucket);
};
exports.deleteByPrefixFromS3 = deleteByPrefixFromS3;
