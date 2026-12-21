import { beforeEach, expect, test, vi } from "vitest";

const sent = vi.hoisted(() => [] as { name: string; input: Record<string, unknown> }[]);
const stored = vi.hoisted(() => new Map<string, Uint8Array>());
const clients = vi.hoisted(() => [] as Record<string, unknown>[]);
const failure = vi.hoisted(() => ({ next: undefined as Error | undefined }));
vi.mock("@aws-sdk/client-s3", () => {
  class NoSuchKey extends Error {}
  const command = (name: string) =>
    class {
      input: Record<string, unknown>;
      name = name;
      constructor(input: Record<string, unknown>) {
        this.input = input;
      }
    };
  return {
    PutObjectCommand: command("put"),
    GetObjectCommand: command("get"),
    DeleteObjectCommand: command("delete"),
    ListObjectsV2Command: command("list"),
    CopyObjectCommand: command("copy"),
    NoSuchKey,
    S3Client: class {
      constructor(configuration: Record<string, unknown>) {
        clients.push(this as unknown as Record<string, unknown>);
        Object.assign(this, { configuration });
      }
      async send(command: { name: string; input: Record<string, unknown> }) {
        sent.push(command);
        if (failure.next) {
          const error = failure.next;
          failure.next = undefined;
          throw error;
        }
        const key = String(command.input.Key);
        if (command.name === "put") stored.set(key, command.input.Body as Uint8Array);
        if (command.name === "copy")
          stored.set(key, stored.get(String(command.input.CopySource).split("/").slice(1).join("/"))!);
        if (command.name === "delete") stored.delete(key);
        if (command.name === "list") {
          const keys = [...stored.keys()].filter((key) => key.startsWith(String(command.input.Prefix))).sort();
          const start = Number(command.input.ContinuationToken ?? 0);
          const page = keys.slice(start, start + 2);
          const more = start + 2 < keys.length;
          return {
            Contents:
              page.length === 0
                ? undefined
                : page.map((Key) => ({ Key, LastModified: new Date(1_000), Size: stored.get(Key)!.length })),
            IsTruncated: more,
            NextContinuationToken: more ? String(start + 2) : undefined,
          };
        }
        if (command.name === "get") {
          const bytes = stored.get(key);
          if (!bytes) throw new NoSuchKey("missing");
          return { ContentType: "image/png", Body: { transformToByteArray: async () => bytes } };
        }
        return {};
      }
    },
  };
});
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: async (
    client: unknown,
    command: { name: string; input: Record<string, unknown> },
    options: { expiresIn: number; signableHeaders?: Set<string> },
  ) =>
    `https://signed.invalid/${command.name}?${new URLSearchParams({
      input: JSON.stringify(command.input),
      expiresIn: String(options.expiresIn),
      signed: [...(options.signableHeaders ?? [])].join(","),
      client: String(clients.includes(client as Record<string, unknown>)),
    })}`,
}));
vi.mock("@vercel/oidc-aws-credentials-provider", () => ({
  awsCredentialsProvider: (options: { roleArn: string }) => ({ provider: options.roleArn }),
}));
const { amazonS3FileStorageFromEnvironment, createAmazonS3FileStorage, fileStorageBranch } =
  await import("@sharadox/file-web-library/amazon-s3-file-storage");

beforeEach(() => {
  sent.length = 0;
  stored.clear();
  clients.length = 0;
});

const roleArn = "arn:aws:iam::123456789012:role/sharadox/storage/luis-pires-decor";
const key = "development/account/avatar/0193.png";
/** The client: the role's credentials, and checksums only where S3 requires them (a browser's upload has none). */
const CLIENT = {
  region: "us-east-1",
  credentials: { provider: roleArn },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
};

test("stores, reads and deletes objects in the Application's bucket through the deployment's own role", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "luis-pires-decor-web-application", roleArn });
  expect(clients[0]!.configuration).toEqual(CLIENT);
  await storage.put(key, new Uint8Array([1, 2]), "image/png");
  expect(sent[0]).toEqual({
    name: "put",
    input: {
      Bucket: "luis-pires-decor-web-application",
      Key: key,
      Body: new Uint8Array([1, 2]),
      ContentType: "image/png",
      CacheControl: "public, max-age=31536000, immutable",
    },
  });
  expect(await storage.get(key)).toEqual({ bytes: new Uint8Array([1, 2]), contentType: "image/png" });
  await storage.remove(key);
  expect(sent[2]).toEqual({ name: "delete", input: { Bucket: "luis-pires-decor-web-application", Key: key } });
  expect(await storage.get(key)).toBeUndefined();
});

test("lists every object under a prefix, page by page", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "b", roleArn });
  expect(await storage.list("x.development/")).toEqual([]);
  for (const name of ["a", "b", "c", "d", "e"])
    await storage.put(`x.development/${name}.png`, new Uint8Array([1]), "image/png");
  await storage.put("development/a.png", new Uint8Array([1]), "image/png");
  sent.length = 0;
  expect((await storage.list("x.development/")).map(({ key }) => key)).toEqual(
    ["a", "b", "c", "d", "e"].map((name) => `x.development/${name}.png`),
  );
  expect(sent.map(({ input }) => input)).toEqual([
    { Bucket: "b", Prefix: "x.development/", ContinuationToken: undefined },
    { Bucket: "b", Prefix: "x.development/", ContinuationToken: "2" },
    { Bucket: "b", Prefix: "x.development/", ContinuationToken: "4" },
  ]);
  expect((await storage.list("development/"))[0]).toEqual({
    key: "development/a.png",
    lastModified: new Date(1_000),
    byteSize: 1,
  });
});

test("another region when configured; other errors are thrown", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "b", region: "eu-west-1", roleArn });
  expect(clients[0]!.configuration).toMatchObject({ region: "eu-west-1" });
  failure.next = new Error("denied");
  await expect(storage.get(key)).rejects.toThrow("denied");
});

test("reads its bucket, region and role from the environment, naming what is missing", () => {
  amazonS3FileStorageFromEnvironment({
    FILE_STORAGE_AMAZON_S3_BUCKET: "luis-pires-decor-web-application",
    FILE_STORAGE_AMAZON_S3_REGION: "us-east-1",
    FILE_STORAGE_AMAZON_S3_ROLE: roleArn,
  });
  expect(clients[0]!.configuration).toEqual(CLIENT);
  expect(() =>
    amazonS3FileStorageFromEnvironment({
      FILE_STORAGE_AMAZON_S3_BUCKET: "b",
      FILE_STORAGE_AMAZON_S3_REGION: "us-east-1",
    }),
  ).toThrow("FILE_STORAGE_AMAZON_S3_ROLE is missing");
  expect(() => amazonS3FileStorageFromEnvironment({})).toThrow("FILE_STORAGE_AMAZON_S3_BUCKET is missing");
  process.env.FILE_STORAGE_AMAZON_S3_BUCKET = "";
  expect(() => amazonS3FileStorageFromEnvironment()).toThrow("FILE_STORAGE_AMAZON_S3_BUCKET is missing");
});

test("the branch the files belong to: FILE_STORAGE_BRANCH, else the deployment's git branch, validated", () => {
  expect(fileStorageBranch({ FILE_STORAGE_BRANCH: "index" })).toBe("index");
  expect(fileStorageBranch({ VERCEL_GIT_COMMIT_REF: "punishment.development" })).toBe("punishment.development");
  expect(fileStorageBranch({ FILE_STORAGE_BRANCH: "development", VERCEL_GIT_COMMIT_REF: "x.development" })).toBe(
    "development",
  );
  expect(() => fileStorageBranch({ FILE_STORAGE_BRANCH: "Main/Branch" })).toThrow(
    "FILE_STORAGE_BRANCH (or VERCEL_GIT_COMMIT_REF) must be a branch name",
  );
  delete process.env.FILE_STORAGE_BRANCH;
  delete process.env.VERCEL_GIT_COMMIT_REF;
  expect(() => fileStorageBranch()).toThrow("must be a branch name");
});

test("copies an object inside the bucket, with the type given and the same caching", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "b", roleArn });
  await storage.put("development/platform/upload/1", new Uint8Array([7]), "image/jpeg");
  await storage.copy("development/platform/upload/1", "development/platform/item-photo/1.jpg", "image/jpeg");
  expect(sent[1]).toEqual({
    name: "copy",
    input: {
      Bucket: "b",
      CopySource: "b/development/platform/upload/1",
      Key: "development/platform/item-photo/1.jpg",
      MetadataDirective: "REPLACE",
      ContentType: "image/jpeg",
      CacheControl: "public, max-age=31536000, immutable",
    },
  });
  expect(stored.get("development/platform/item-photo/1.jpg")).toEqual(new Uint8Array([7]));
});

test("a key with characters to escape is escaped in the copy's source", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "b", roleArn });
  stored.set("a b/c", new Uint8Array([1]));
  await storage.copy("a b/c", "d", "image/png");
  expect(sent[0]!.input.CopySource).toBe("b/a%20b/c");
});

test("a presigned address to upload to: its type and length signed, so S3 takes nothing else", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "b", roleArn });
  const address = await storage.createUploadAddress("development/platform/upload/1", {
    contentType: "image/heic",
    byteSize: 3_000_000,
    expiresInSeconds: 900,
  });
  expect(address.method).toBe("PUT");
  expect(address.headers).toEqual({ "content-type": "image/heic" });
  const url = new URL(address.url);
  expect(url.pathname).toBe("/put");
  expect(JSON.parse(url.searchParams.get("input")!)).toEqual({
    Bucket: "b",
    Key: "development/platform/upload/1",
    ContentType: "image/heic",
    ContentLength: 3_000_000,
  });
  expect(url.searchParams.get("expiresIn")).toBe("900");
  expect(url.searchParams.get("signed")).toBe("content-type,content-length");
  expect(url.searchParams.get("client")).toBe("true");
});

test("a presigned address to read from, as a download with its name when asked", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "b", roleArn });
  const read = new URL(await storage.createReadAddress("k.png", { expiresInSeconds: 300 }));
  expect(read.pathname).toBe("/get");
  expect(JSON.parse(read.searchParams.get("input")!)).toEqual({ Bucket: "b", Key: "k.png" });
  expect(read.searchParams.get("expiresIn")).toBe("300");
  const download = new URL(
    await storage.createReadAddress("k.pdf", { expiresInSeconds: 60, downloadName: 'Order "1" ç.pdf' }),
  );
  expect(JSON.parse(download.searchParams.get("input")!)).toEqual({
    Bucket: "b",
    Key: "k.pdf",
    ResponseContentDisposition: `attachment; filename="Order _1_ _.pdf"; filename*=UTF-8''Order%20%221%22%20%C3%A7.pdf`,
  });
});

test("a download name's characters RFC 8187 doesn't allow bare are escaped too", async () => {
  const storage = createAmazonS3FileStorage({ bucket: "b", roleArn });
  const download = new URL(
    await storage.createReadAddress("k.pdf", { expiresInSeconds: 60, downloadName: "it's (1)*.pdf" }),
  );
  expect(JSON.parse(download.searchParams.get("input")!).ResponseContentDisposition).toBe(
    `attachment; filename="it's (1)*.pdf"; filename*=UTF-8''it%27s%20%281%29%2A.pdf`,
  );
});
