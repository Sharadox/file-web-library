import type { FileServer } from "@sharadox/file-web-library/file-server/type";
import type { MemoryFileStorage } from "@sharadox/file-web-library/memory-file-storage/type";

/** A file server for tests, its memory storage in view, and the way to close its database. */
export interface TestFileServer {
  server: FileServer;
  storage: MemoryFileStorage;
  close(): Promise<void>;
}

/** Where a test server's files go, and its storage's clock. */
export interface TestFileServerOptions {
  /** `test.development` by default. */
  branch?: string;
  /** `test` by default. */
  area?: string;
  /** The storage's clock (the real one by default). */
  now?: () => number;
}
