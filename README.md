# @sharadox/file-web-library

Files for web applications: storage in S3 with a database row for every object, direct uploads through a quarantine,
and the security checks every upload passes (type from the content, size, dimensions, PDF and SVG safety).

- **Storage:** a `FileStorage` (S3 through the deployment's own role with no stored key, or memory for tests) that
  stores, reads, copies, lists and deletes objects, and gives presigned addresses to upload to and read from.
- **Keys:** every object's key is `<branch>/<area>/<thing>/<UUIDv7>.<extension>`, derived from its row
  (`index/platform/item-photo/0193….heic`); each branch, and each application's area, has its own prefix.
- **Rows first, objects first:** a file's row is written before its object is stored, and its object is deleted
  (and confirmed gone) before its row. Every object has a row; a row another row keeps (`RESTRICT`) stops a
  deletion before any object goes.
- **Checks in code,** whatever the browser checked: the type from the content (magic bytes), the declared type and
  the name's extension, the byte limit, no polyglot, the image decoded whole within its width, height and pixel
  limits (sharp), SVGs with nothing that runs or loads, PDFs with no JavaScript, launch or open actions, embedded
  files or encryption (`checkPdf`), HEIC's size from its structure.
- **Direct uploads:** a server function takes at most a few megabytes (Vercel's: 4.5 MB), so big photos go from the
  browser straight to S3 through a presigned PUT into a quarantine key, then the server checks them and copies them
  to their key (`createUpload`, `sendFile`, `completeUpload`, or all three with `uploadFile` and `FileDrop`).

## Install

```sh
pnpm add @sharadox/file-web-library
```

It needs `kysely`, `@sharadox/database-web-library` (migrations, audit and type checks) and, for the S3 storage,
`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` and `@vercel/oidc-aws-credentials-provider` (its dependencies).
`FileDrop` and `FileLink` need React, Next.js and `@sharadox/interface-web-library` (0.7, installed with it, so applications share one copy). Tests that start a database need
`@electric-sql/pglite` (a development dependency).

## Configuration

### The tables

`FILE_MIGRATIONS` (`/file-migration`) creates the tables in the application's schema. Apply them with
database-web-library's `migrate`, after the schema's own first migration has created the audit and type-count
functions (`auditMigration`, `typeCountMigration`); their SQL names no schema, the search path picks it.

| Table                                                                                              | Holds                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file_branch`, `file_thing`                                                                        | The branches (`development`) and things (`item-photo`) files are stored under: rows by identifier, added the first time; `RESTRICT` while a file is there. |
| `file`                                                                                             | Its branch, its thing and its size.                                                                                                                        |
| `file_png`, `file_jpeg`, `file_gif`, `file_webp`, `file_avif`, `file_svg`, `file_heic`, `file_pdf` | Its type: exactly one row per file, checked at commit.                                                                                                     |
| `file_original_name`                                                                               | The name it was uploaded with (only when it was uploaded).                                                                                                 |
| `upload`                                                                                           | An upload not yet completed: its branch, declared type, file name and size. Swept after a day.                                                             |

Every table has a UUIDv7 `id` and the audit columns. What a file belongs to is the application's own table (a link
such as `file_item (file_id, item_id)`), written in the same transaction through `insertFile`'s `link`; a document
with legal value refers to its file with `ON DELETE RESTRICT`, which `removeFiles` respects.

```ts
import { migrate } from "@sharadox/database-web-library/migration";
import { FILE_MIGRATIONS } from "@sharadox/file-web-library/file-migration";

await migrate(database, [schemaMigration, ...FILE_MIGRATIONS], { table: "platform_migration" });
```

### The server

Every server function takes a `FileServer` (`/file-server/type`):

```ts
import {
  amazonS3FileStorageFromEnvironment,
  fileStorageBranch,
} from "@sharadox/file-web-library/amazon-s3-file-storage";

const server: FileServer<PlatformDatabase> = {
  database, // Kysely, its search path at the schema the migrations were applied to
  fileStorage: amazonS3FileStorageFromEnvironment(), // FILE_STORAGE_AMAZON_S3_BUCKET, _REGION, _ROLE
  branch: fileStorageBranch(), // FILE_STORAGE_BRANCH, else VERCEL_GIT_COMMIT_REF
  area: "platform", // the keys' second segment, the same for every file of the schema
};
```

The S3 role needs `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on the branch's objects and `s3:ListBucket`
on its prefix. Direct uploads also need the bucket's CORS to allow the site's origin to `PUT` (with the
`content-type` header).

## API

Each export is imported from its own path, `@sharadox/file-web-library/<module>`.

### Storage

| Module                   | Exports                                                                                                                                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file-storage/type`      | `FileStorage` (`put`, `get`, `copy`, `remove`, `list`, `createUploadAddress`, `createReadAddress`), `StoredObject`, `ListedObject` (`key`, `lastModified`, `byteSize`), `UploadAddress` (`url`, `method`, `headers`), `UploadAddressOptions`, `ReadAddressOptions`.                   |
| `amazon-s3-file-storage` | `createAmazonS3FileStorage({ bucket, region?, roleArn })` (the Vercel OIDC identity exchanged for the role; upload addresses sign the type and length; checksums only where S3 requires them), `amazonS3FileStorageFromEnvironment(environment?)`, `fileStorageBranch(environment?)`. |
| `memory-file-storage`    | `createMemoryFileStorage({ now? })`: storage in memory for tests, with `objects` and `modified` in view; its addresses end in `.invalid`.                                                                                                                                             |
| `file-key`               | `fileKey({ branch, area, thing, fileId, extension })`, `fileKeyPrefix(branch)`, `fileAreaPrefix(branch, area)`, `uploadKey({ branch, area, uploadId })`.                                                                                                                              |
| `branch-check`           | `isBranchName(text)`: lowercase letters and digits joined by single `.` or `-`, at most 100 characters.                                                                                                                                                                               |
| `file-object-delete`     | `deleteFileObjects(fileStorage, keys)`: each deleted and read back; false at the first one still there.                                                                                                                                                                               |
| `orphan-object-sweep`    | `sweepOrphanObjects(fileStorage, { prefix, now, maximumAge?, readKnownKeys })`: deletes old objects no row knows.                                                                                                                                                                     |

### Checks

| Module              | Exports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `upload-check`      | `checkUpload(bytes, { declaredType, fileName?, types?, maximumBytes?, maximumPdfBytes?, maximumWidth?, maximumHeight?, maximumPixels? })` → `{ accepted: true, contentType, extension, width?, height? }` or `{ accepted: false, reason }` (`empty`, `size`, `type`, `mismatch`, `extension`, `unsafe`, `polyglot`, `corrupt`, `dimensions`); `UPLOAD_MAXIMUM_BYTES` (5 MiB), `UPLOAD_MAXIMUM_SIDE` (4096), `UPLOAD_MAXIMUM_PIXELS`. `types` defaults to the images a browser shows; HEIC and PDF only when asked. |
| `file-type`         | `FILE_TYPES` (identifier, media type, key extension, accepted file name extensions and declared types, table), `IMAGE_FILE_TYPES`, `fileTypeOf(contentType)`.                                                                                                                                                                                                                                                                                                                                                      |
| `image-type`        | `sniffImageType(bytes)`: PNG, JPEG, GIF, WebP, AVIF, SVG or HEIC from the bytes.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `image-end`         | `findImageEnd(bytes, contentType)`: where the image's own data ends (anything after it is a polyglot).                                                                                                                                                                                                                                                                                                                                                                                                             |
| `heic-size`         | `readHeicSize(bytes)`: the largest image spatial extent (`ispe`), without decoding.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `pdf-check`         | `checkPdf(bytes, { maximumInflatedBytes? })` → `{ safe: true }` or `{ safe: false, reason }` (`header`, `trailer`, `encrypted`, `javascript`, `launch`, `embedded-file`, `open-action`, `additional-action`, `filter`, `stream`). Names are read with their `#xx` escapes, also inside Flate-compressed streams (object streams).                                                                                                                                                                                  |
| `svg-check`         | `checkSvg(text)`: nothing that could run or load anything.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `foreign-signature` | `findForeignSignature(bytes, { ignore? })`: a zip, PDF, archive or web page hidden inside.                                                                                                                                                                                                                                                                                                                                                                                                                         |

HEIC (iPhones' photos) is checked by its structure and size, not decoded: no decoder Next.js uses reads HEVC, so an
application shows HEIC files as downloads, or converts photos in the browser before uploading them.

### Files in the database

| Module               | Exports                                                                                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file-migration`     | `FILE_MIGRATIONS`.                                                                                                                                                                                                                      |
| `file-database/type` | `FileDatabase` and its tables.                                                                                                                                                                                                          |
| `file-server/type`   | `FileServer<Schema>`.                                                                                                                                                                                                                   |
| `file-record`        | `insertFile(server, { thing, contentType, byteSize, originalName?, link?, now? })` → `{ fileId, key }` (its row first, in one transaction with `link`); `readFiles(server, { fileIds } \| { branch })` → `StoredFile[]` (oldest first). |
| `file-delete`        | `removeFiles(server, { fileIds })` → `{ removed: true, count }` or `{ removed: false, reason: "file-storage" \| "file-kept" }`: rows deleted in a transaction, objects deleted and confirmed, then committed.                           |
| `file-sweep`         | `sweepOrphanFiles(server, { now? })`: day-old objects of the server's branch and area that no file or upload knows. Run daily.                                                                                                          |
| `branch-file-delete` | `deleteBranchFiles(server, { branch })`: a gone branch's files, uploads and leftover objects in the area, then its row.                                                                                                                 |
| `file-read-address`  | `createFileReadAddress(server, { fileId, expiresInSeconds?, download? })`: a presigned GET (five minutes), as a download under its original name when asked.                                                                            |
| `identifier-row`     | `identifierRowId(database, "file_branch" \| "file_thing", identifier)`.                                                                                                                                                                 |
| `uuid-list`          | `uuidList(texts)`: the texts that are UUIDs, as a subquery for `in`.                                                                                                                                                                    |

### Direct uploads

| Module            | Exports                                                                                                                                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `upload-create`   | `createUpload(server, { declaredType, fileName, byteSize, types?, maximumBytes?, maximumPdfBytes?, expiresInSeconds?, now? })` → `{ created: true, uploadId, address, expiresAt }` or `{ created: false, reason }` (`empty`, `size`, `type`, `extension`, `name`). |
| `upload-complete` | `completeUpload(server, { uploadId, thing, originalName?, link?, now?, …checkUpload's options })` → `{ completed: true, file, width?, height? }` or `{ completed: false, reason }` (`upload`, `object`, or a check's reason).                                      |
| `upload-sweep`    | `sweepUploads(server, { now? })`: uploads never completed, a day old or more (object first, then row). Run daily.                                                                                                                                                  |
| `file-send`       | `sendFile(address, file, { onProgress?, signal? })` (browser): the PUT with its progress.                                                                                                                                                                          |
| `file-upload`     | `uploadFile(file, { createUpload, completeUpload }, { onProgress?, signal?, send? })` (browser) → `{ uploaded: true, file }` or `{ uploaded: false, reason }`.                                                                                                     |
| `file-drop`       | `FileDrop` (client component): a zone files are dropped on or chosen in, each uploaded with its progress bar, every result a notification (inside interface-web-library's `ToastProvider`).                                                                        |
| `file-link`       | `FileLink` (`ButtonLinkProperties`): next/link's `Link` that never prefetches, for links to stored files (`/file/<id>.pdf`), whose redirect to storage a prefetch can't follow (CORS); for `Button`'s `link`.                                                      |
| `file-address`    | `isFileAddress(href)`: whether an address is a stored file's (`/file/…`), so its link is drawn with `FileLink`.                                                                                                                                                    |

### Tests

| Module             | Exports                                                                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `test-file-server` | `createTestFileServer({ branch?, area?, now? })` → `{ server, storage, close }`: PGlite with the migrations in `public`, and a memory storage. |
| `test-image`       | `createTestImage(format, { width?, height? })`: a real PNG, JPEG, GIF, WebP, AVIF, SVG, or a HEIC's structure.                                 |
| `test-pdf`         | `createTestPdf({ catalog?, objects?, trailer? })`: a real one-page PDF, with whatever is asked for added.                                      |

## Examples

A direct upload, the server's two steps as server actions:

```ts
"use server";
export async function startPhotoUpload(file: UploadAnnouncement) {
  return createUpload(server, { ...file, ...PHOTO_LIMITS });
}
export async function completePhotoUpload(uploadId: string) {
  return completeUpload(server, {
    uploadId,
    thing: "item-photo",
    ...PHOTO_LIMITS,
    link: (transaction, fileId) =>
      transaction
        .insertInto("file_item")
        .values({ file_id: fileId, item_id: itemId })
        .execute()
        .then(() => undefined),
  });
}
const PHOTO_LIMITS = {
  types: ["png", "jpeg", "webp", "avif", "gif", "heic", "pdf"],
  maximumBytes: 25 * 1024 * 1024,
  maximumPdfBytes: 20 * 1024 * 1024,
  maximumWidth: 12_000,
  maximumHeight: 12_000,
  maximumPixels: 144_000_000,
} as const;
```

```tsx
<FileDrop
  accept="image/*,image/heic,application/pdf"
  multiple
  words={words}
  createUpload={startPhotoUpload}
  completeUpload={completePhotoUpload}
  onUploaded={(file) => add(file)}
/>
```

The daily maintenance:

```ts
await sweepUploads(server);
await sweepOrphanFiles(server);
```

## License

Sharadox Open Source License (Licença de Código Aberto Sharadox): see [LICENSE.md](LICENSE.md).
