/** The identifier of a type of file stored. */
export type FileTypeIdentifier = "png" | "jpeg" | "gif" | "webp" | "avif" | "svg" | "heic" | "pdf";

/** A type of file stored: its media type, its object's extension, the names and types it may come with, its table. */
export interface FileType {
  identifier: FileTypeIdentifier;
  /** The media type it is stored and served with (`image/png`). */
  contentType:
    | "image/png"
    | "image/jpeg"
    | "image/gif"
    | "image/webp"
    | "image/avif"
    | "image/svg+xml"
    | "image/heic"
    | "application/pdf";
  /** The extension of its objects' keys (`jpg`). */
  extension: "png" | "jpg" | "gif" | "webp" | "avif" | "svg" | "heic" | "pdf";
  /** The extensions an uploaded file's name may end with (`jpg`, `jpeg`, `jfif`), in lowercase. */
  fileNameExtensions: readonly string[];
  /** The media types a browser may declare for it (`image/heic`, `image/heif`). */
  declaredTypes: readonly string[];
  /** The table whose row says a file is of this type (`file_png`). */
  table: `file_${FileTypeIdentifier}`;
}
