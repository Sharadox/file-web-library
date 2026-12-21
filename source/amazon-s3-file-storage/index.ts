import { isBranchName } from "@sharadox/file-web-library/branch-check";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { awsCredentialsProvider } from "@vercel/oidc-aws-credentials-provider";
import type { AmazonS3FileStorageOptions } from "@sharadox/file-web-library/amazon-s3-file-storage/type";
import type { FileStorage, ListedObject } from "@sharadox/file-web-library/file-storage/type";

/** Objects are immutable (a new file gets a new key), so they are cached for a year. */
const CACHE_CONTROL = "public, max-age=31536000, immutable";

/** A key in a copy's source, each segment escaped. */
const escapeKey = (key: string) => key.split("/").map(encodeURIComponent).join("/");

/**
 * A `Content-Disposition` to download as `name`: a plain-ASCII `filename` for old clients (anything else, quotes and
 * backslashes as `_`) and the exact name as `filename*` (RFC 6266, RFC 8187).
 */
const attachment = (name: string) =>
  `attachment; filename="${name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(
    name,
  ).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)}`;

/**
 * Files in a private S3 bucket, reached with the deployment's own short-lived identity: the Vercel OIDC token is
 * exchanged for the role's credentials (no stored key). Keys are whole object keys (`fileKey`), so each branch's
 * files sit under its own folder (`<branch>/…`). The role needs `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on
 * the branch's objects and `s3:ListBucket` on its prefix (listing also makes a missing object read as missing, not
 * forbidden). Objects are immutable: a new file gets a new key, so they are cached for a year. Upload addresses are
 * presigned PUTs whose content type and length are signed (the bucket's CORS must allow the site's origin to PUT);
 * checksums are computed only where S3 requires them, as a browser's upload carries none.
 *
 * @example
 * const storage = createAmazonS3FileStorage({ bucket: "luis-pires-decor-web-application", roleArn });
 */
export function createAmazonS3FileStorage({
  bucket,
  region = "us-east-1",
  roleArn,
}: AmazonS3FileStorageOptions): FileStorage {
  const client = new S3Client({
    region,
    credentials: awsCredentialsProvider({ roleArn }),
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return {
    put: async (key, bytes, contentType) => {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
          CacheControl: CACHE_CONTROL,
        }),
      );
    },
    copy: async (from, to, contentType) => {
      await client.send(
        new CopyObjectCommand({
          Bucket: bucket,
          CopySource: `${bucket}/${escapeKey(from)}`,
          Key: to,
          MetadataDirective: "REPLACE",
          ContentType: contentType,
          CacheControl: CACHE_CONTROL,
        }),
      );
    },
    get: async (key) => {
      try {
        const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return { bytes: await object.Body!.transformToByteArray(), contentType: object.ContentType! };
      } catch (error) {
        if (error instanceof NoSuchKey) return undefined;
        throw error;
      }
    },
    remove: async (key) => {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    list: async (prefix) => {
      const listed: ListedObject[] = [];
      let token: string | undefined;
      do {
        const page = await client.send(
          new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
        );
        for (const object of page.Contents ?? [])
          listed.push({ key: object.Key!, lastModified: object.LastModified!, byteSize: object.Size! });
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
      return listed;
    },
    createUploadAddress: async (key, { contentType, byteSize, expiresInSeconds }) => ({
      url: await getSignedUrl(
        client,
        new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: byteSize }),
        { expiresIn: expiresInSeconds, signableHeaders: new Set(["content-type", "content-length"]) },
      ),
      method: "PUT",
      headers: { "content-type": contentType },
    }),
    createReadAddress: (key, { expiresInSeconds, downloadName }) =>
      getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ...(downloadName ? { ResponseContentDisposition: attachment(downloadName) } : {}),
        }),
        { expiresIn: expiresInSeconds },
      ),
  };
}

const required = (environment: Record<string, string | undefined>, name: string) => {
  const value = environment[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
};

/**
 * The Application's S3 file storage, configured by the deployment's environment: `FILE_STORAGE_AMAZON_S3_BUCKET`
 * (the bucket is the Application, for example `luis-pires-decor-web-application`), `FILE_STORAGE_AMAZON_S3_REGION`
 * (`us-east-1`) and `FILE_STORAGE_AMAZON_S3_ROLE` (the role taken with the Vercel OIDC identity). Throws naming the
 * first one missing.
 *
 * @example
 * const fileStorage = amazonS3FileStorageFromEnvironment();
 */
export function amazonS3FileStorageFromEnvironment(
  environment: Record<string, string | undefined> = process.env,
): FileStorage {
  return createAmazonS3FileStorage({
    bucket: required(environment, "FILE_STORAGE_AMAZON_S3_BUCKET"),
    region: required(environment, "FILE_STORAGE_AMAZON_S3_REGION"),
    roleArn: required(environment, "FILE_STORAGE_AMAZON_S3_ROLE"),
  });
}

/**
 * The git branch a deployment's files belong to, for the account server's `application.branch`: `FILE_STORAGE_BRANCH`,
 * else `VERCEL_GIT_COMMIT_REF` (the branch Vercel built: `index`, `development`, `<feature>.development`), validated
 * as a branch name (anything else throws).
 *
 * @example
 * const server = { …, application: { identifier: "luis-pires-decor", branch: fileStorageBranch() } };
 */
export function fileStorageBranch(environment: Record<string, string | undefined> = process.env): string {
  const value = environment.FILE_STORAGE_BRANCH || environment.VERCEL_GIT_COMMIT_REF || "";
  if (!isBranchName(value)) throw new Error("FILE_STORAGE_BRANCH (or VERCEL_GIT_COMMIT_REF) must be a branch name");
  return value;
}
