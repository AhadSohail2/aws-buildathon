import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | undefined;

export function bucketName() {
  const bucket = process.env.AWS_S3_BUCKET?.trim();
  if (!bucket) throw new Error("AWS_S3_BUCKET is not set.");
  return bucket;
}

export function s3Client() {
  if (client) return client;
  const endpoint = process.env.AWS_S3_ENDPOINT?.trim();
  client = new S3Client({
    region: process.env.AWS_REGION?.trim() || "us-east-1",
    ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
  });
  return client;
}

export function getS3Url(key: string): string {
  const base = process.env.NEXT_PUBLIC_AWS_S3_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (base) return `${base}/${key}`;
  const region = process.env.AWS_REGION?.trim() || "us-east-1";
  return `https://${bucketName()}.s3.${region}.amazonaws.com/${key}`;
}

/** Pre-signed PUT URL for a direct browser upload. Expires in 5 minutes. */
export async function getLogoUploadUrl(key: string, contentType: string): Promise<string> {
  return getSignedUrl(
    s3Client(),
    new PutObjectCommand({ Bucket: bucketName(), Key: key, ContentType: contentType }),
    { expiresIn: 300 },
  );
}

/** Upload a buffer from the server and return the public object URL. */
export async function uploadBuffer(key: string, body: Buffer, contentType: string): Promise<string> {
  await s3Client().send(
    new PutObjectCommand({
      Bucket: bucketName(),
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  return getS3Url(key);
}
