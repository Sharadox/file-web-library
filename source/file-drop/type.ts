import type { StoredFile } from "@sharadox/file-web-library/file-record/type";
import type { FileUploadOptions, UploadActions } from "@sharadox/file-web-library/file-upload/type";

/** What a file drop says, in the reader's language, Title Case where it names. */
export interface FileDropWords {
  /** The zone's name ("Add Photos"). */
  title: string;
  /** What to do ("Drop photos or PDFs here, or choose them."). */
  hint: string;
  /** The button that opens the file picker ("Choose Files"). */
  choose: string;
  /** Said once a file is stored ("Uploaded."). */
  done: string;
  /** Said when an upload failed without an answer (offline, a crash). */
  failed: string;
  /** The words of a refusal's reason (`size`, `type`, `send`, `unsafe`…). */
  explain(reason: string): string;
}

export interface FileDropProperties extends UploadActions {
  /** The file picker's `accept` ("image/jpeg,image/heic,application/pdf"); the server checks again whatever it says. */
  accept: string;
  /** Several files at once. */
  multiple?: boolean;
  disabled?: boolean;
  words: FileDropWords;
  /** Called with each file once it is stored. */
  onUploaded?(file: StoredFile): void;
  /** How the bytes travel (`sendFile` by default; tests give their own). */
  send?: FileUploadOptions["send"];
  className?: string;
}
