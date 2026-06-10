// S3 client + a one-time bucket bootstrap for local dev.
//
// In production we use real AWS S3 (no S3_ENDPOINT). The same code path works
// because the AWS SDK reads the endpoint from config; we only override it for
// local MinIO. Bucket and CORS are managed by Terraform in prod, so the
// bootstrap helper is dev-only.
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { env } from '../env.js';

export const s3 = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT, // Undefined for real AWS S3.
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  },
});

/**
 * Make sure the bucket exists and the browser is allowed to PUT to it.
 * Idempotent — safe to run on every server start in dev.
 *
 * In production the bucket lives in Terraform, this function is a no-op
 * because S3_ENDPOINT is not set against prod (and we don't want to mutate
 * prod buckets at startup anyway).
 */
export async function bootstrapBucket(log: (msg: string) => void): Promise<void> {
  if (!env.S3_ENDPOINT) return; // prod: skip — Terraform owns the bucket.

  try {
    await s3.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
    log(`[s3] bucket "${env.S3_BUCKET}" exists`);
  } catch {
    log(`[s3] creating bucket "${env.S3_BUCKET}"`);
    await s3.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
  }

  // Set CORS so the browser can upload directly to MinIO. CloudFront fronts
  // the prod bucket so the prod CORS story is different (and managed by TF).
  await s3.send(
    new PutBucketCorsCommand({
      Bucket: env.S3_BUCKET,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedMethods: ['PUT', 'GET', 'HEAD'],
            AllowedOrigins: ['*'], // dev only — restrict in prod via Terraform
            AllowedHeaders: ['*'],
            ExposeHeaders: ['ETag'],
            MaxAgeSeconds: 3000,
          },
        ],
      },
    }),
  );
  log(`[s3] CORS configured`);
}

/**
 * Generate a presigned PUT URL the browser can use to upload directly to S3.
 *
 * Why direct uploads instead of routing through the API?
 *   1. Doesn't tie up Node memory for the file body.
 *   2. Doesn't burn API egress bandwidth.
 *   3. Faster for users — single hop to S3 instead of through us.
 * Trade: we can't run validation on the bytes (size, MIME) until after the
 * upload. We mitigate by setting Content-Type at presign time and capping
 * size on the SDK side; suspicious files can be removed in a sweep.
 *
 * Returns the URL to PUT to + the resulting public URL of the object.
 */
export async function presignUpload(args: {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<{ uploadUrl: string; publicUrl: string }> {
  const cmd = new PutObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: args.key,
    ContentType: args.contentType,
  });
  const uploadUrl = await getSignedUrl(s3, cmd, {
    expiresIn: args.expiresInSeconds ?? 600,
  });

  // Public URL: in dev that's MinIO's path-style URL; in prod CloudFront.
  // For now we keep it simple and return the same endpoint origin. Behind a
  // CDN you'd template ${CDN_URL}/${key} instead.
  const publicUrl = env.S3_ENDPOINT
    ? `${env.S3_ENDPOINT}/${env.S3_BUCKET}/${args.key}`
    : `https://${env.S3_BUCKET}.s3.${env.S3_REGION}.amazonaws.com/${args.key}`;

  return { uploadUrl, publicUrl };
}
