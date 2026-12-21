/** How a file is sent: told how far it has come, and stopped by a signal. */
export interface FileSendOptions {
  /** Called as bytes go: how many are sent, of how many. */
  onProgress?(loaded: number, total: number): void;
  signal?: AbortSignal;
}
