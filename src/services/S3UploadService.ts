// utils/s3Uploader.ts
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import mime from 'mime-types';

const s3 = new S3Client({
  region: process.env.AWS_REGION!,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

interface UploadParams {
  buffer: Buffer;
  keyPrefix: string; // e.g. 'jd-files/'
  fileName?: string; // optional custom name
  contentType?: string; // e.g. 'application/pdf'
  bucket?: string; // optional override
}

/**
 * Uploads a file to S3 and returns its public URL
 */
export const uploadToS3 = async ({
  buffer,
  keyPrefix,
  fileName,
  bucket = process.env.AWS_S3_BUCKET!,
}: UploadParams): Promise<{ url: string; key: string }> => {
  const finalFileName = fileName || `${uuidv4()}.pdf`;
  const key = path.join(keyPrefix, finalFileName);
  const contentType = mime.lookup(finalFileName) || 'application/octet-stream';

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  });

  await s3.send(command);

  const url = `https://${bucket}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
  return { url, key };
};
