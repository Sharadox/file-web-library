# file-web-library: agent guide

Read the workspace guide first, [`../sharadox-tool/AGENTS.md`](https://github.com/Sharadox/sharadox-tool/blob/index/AGENTS.md): its rules are never broken, and its topic files in `../sharadox-tool/agent/topic/` (`library.md` and `engineering-standard.md` here) hold the details. This file holds only what is particular to this repository.

## What it is for

Files for web applications: storage in S3 with a database row for every object, direct uploads through a quarantine, and the security checks every upload passes (type from the content, size, dimensions, PDF and SVG safety).

## Layout

The standard layout (see `engineering-standard.md`), and:

- `source/file-migration/`: the library's migrations, forward only (`file/0001-file`; never edit one once applied, add the next), applied by the application into its own schema
- `source/test-*/`: test helpers (a file server on PGlite, images, PDFs), for this library's tests and applications' own
- `source/style/`: the Sass tokens of the components, read from interface-web-library's custom properties

## Commands

`pnpm install`, then `pnpm verify` runs every quick check (format, lint, type check, unit tests, build); `ship` runs it before pushing. Also:

- **Test:** `pnpm test:unit` (Vitest, 100% coverage), `pnpm test:benchmark`.
- **Build:** `pnpm build`.
- **Documentation:** `pnpm documentation:build` (`documentation-generate`: `documentation.json`, `llms.txt` and the README from the JSDoc and `source/guide/index.md`; never edit those three by hand, `pnpm lint` fails while they are stale).

## Particular to it

- **External files first:** an object's row is written before the object, and the object is deleted and confirmed gone before its row (`removeFiles`); a row another row keeps (`RESTRICT`) stops a deletion before any object goes.
- **Every upload passes `checkUpload`** in code before it is kept, whatever the browser checked; direct uploads land in the quarantine (`<branch>/<area>/upload/<id>`) and become files only through `completeUpload`.
- Object keys are `<branch>/<area>/<thing>/<UUIDv7>.<extension>`; listings and deletions stay inside the server's own `<branch>/<area>/`, so applications sharing a bucket never touch each other's objects.

## Specialist

An agent opened here is this repository's specialist (the workspace guide's "Agents and worktrees"): it changes only this repository, ships with `ship`, `check` and `merge`, and reports back to the orchestrator.

## License

Sharadox Open Source License (Licença de Código Aberto Sharadox), version 0.3.0 (`LICENSE.md`; see `license.md`).
