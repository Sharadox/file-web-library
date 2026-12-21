/** Which file to read, for how long, and whether to download it. */
export interface FileReadAddress {
  fileId: string;
  /** Five minutes by default. */
  expiresInSeconds?: number;
  /** Downloads it under its original name (or `<thing>.<extension>`) rather than showing it. */
  download?: boolean;
}
