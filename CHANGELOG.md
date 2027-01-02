# Changelog

What changed in each version of `@sharadox/file-web-library`, newest first.

## 0.1.17

Documentation from its JSDoc: documentation.json, llms.txt and a short README, written by documentation-generate; a shorter agent guide.

## 0.1.16

Requires interface-web-library ^0.7.1 (was ^0.6.4), so applications on interface 0.7 install one copy of it. No API change: interface 0.7 only added EncryptionBadge.

## 0.1.15

interface-web-library 0.5.13: on a phone a card's buttons share the row even when drawn wide.

## 0.1.14

interface-web-library 0.5.12: a card's actions on one row, open lists never painted over.

## 0.1.13

One copy of each library: interface 0.5.11-development.80.

## 0.1.12

Interface 0.5.10-development.75 (one copy across the sites).

## 0.1.11

interface-web-library 0.5.9: notifications above dialogs.

## 0.1.10

Built with interface-web-library 0.5.8-development.69.

## 0.1.9

Uses interface-web-library 0.5.7-development.66 (NumberField sends pasted and filled-in numbers at once; Select never wider than its box), so every library of the platform installs one copy of it.

## 0.1.8

Uses the newest development builds (web-library 0.12.1-development.75, interface-web-library 0.5.5-development.59 and the libraries below them), so the Luis Pires Decor sites install one copy of each.

## 0.1.7

Uses interface-web-library 0.5.4-development.56, so the platform installs one copy of it.

## 0.1.6

FileLink (a link to a stored file that never prefetches) and isFileAddress, moved here from platform-web-library and referral-web-library.

## 0.1.5

interface-web-library 0.5.3: one copy.

## 0.1.4

`createUpload` joins the transaction its database is already in (as `insertFile` does), so an application's operation can start an upload inside its own transaction.

## 0.1.3

Moves to interface-web-library 0.5.2-development.50 (Card and EditablePanel wrap their actions on narrow screens; FilterBar wraps), the one interface build every site shares.

## 0.1.2

database-web-library 0.8.0's development build, the one account-web-library uses, and its `databaseErrorCode` in `removeFiles` instead of reading the code by hand; kysely from ^0.28.20 like the account library, so a site holds one copy.

## 0.1.1

Transactions come from database-web-library's `inTransaction` (`transaction`, 0.7.0), not a private copy.

## 0.1.0

The first version, taken out of account-web-library and grown for the platform:

- From account-web-library: the file storage (S3 through the deployment's role, memory for tests), object keys,
  branch names, and the upload checks (`checkUpload`, `checkSvg`, `sniffImageType`, `findImageEnd`,
  `findForeignSignature`, `createTestImage`).
- HEIC: known by its brands, sized from its structure (`readHeicSize`), checked without decoding.
- PDF: `checkPdf` (header and trailer, no JavaScript, launch or open actions, actions on events, embedded files,
  encryption or filters it can't look through, also inside compressed streams), `createTestPdf`.
- `checkUpload` takes the types it accepts (`types`, the images a browser shows by default) and a PDF byte limit.
- The storage copies objects, lists their sizes, and gives presigned addresses to upload to and read from.
- Its own tables (`FILE_MIGRATIONS`) and the functions on them: `insertFile`, `readFiles`, `removeFiles`,
  `sweepOrphanFiles`, `deleteBranchFiles`, `createFileReadAddress`.
- Direct uploads through a quarantine: `createUpload`, `sendFile`, `uploadFile`, `completeUpload`, `sweepUploads`,
  and the `FileDrop` component.
