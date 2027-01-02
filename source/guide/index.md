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
