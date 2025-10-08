// utils/s3Uploader.ts
import { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } from '@aws-sdk/client-s3';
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

/**
 * Delete a single file from S3
 */
export const deleteFromS3 = async (
  key: string,
  bucket: string = process.env.AWS_S3_BUCKET!
): Promise<void> => {
  const command = new DeleteObjectCommand({
    Bucket: bucket,
    Key: key,
  });

  await s3.send(command);
};

/**
 * Delete multiple files from S3 by their keys
 */
export const deleteMultipleFromS3 = async (
  keys: string[],
  bucket: string = process.env.AWS_S3_BUCKET!
): Promise<{ deletedCount: number; errors: any[] }> => {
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
  const errors: any[] = [];

  for (const chunk of chunks) {
    try {
      const command = new DeleteObjectsCommand({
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
    } catch (error) {
      errors.push({ chunk, error });
    }
  }

  return { deletedCount, errors };
};

/**
 * Delete all files with a specific prefix from S3
 */
export const deleteByPrefixFromS3 = async (
  prefix: string,
  bucket: string = process.env.AWS_S3_BUCKET!
): Promise<{ deletedCount: number; errors: any[] }> => {
  const keys: string[] = [];
  let continuationToken: string | undefined;

  // List all objects with the given prefix
  do {
    const listCommand = new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix,
      ContinuationToken: continuationToken,
    });

    const listResponse = await s3.send(listCommand);
    
    if (listResponse.Contents) {
      keys.push(...listResponse.Contents.map((obj) => obj.Key!).filter(Boolean));
    }

    continuationToken = listResponse.NextContinuationToken;
  } while (continuationToken);

  // Delete all found objects
  return deleteMultipleFromS3(keys, bucket);
};
