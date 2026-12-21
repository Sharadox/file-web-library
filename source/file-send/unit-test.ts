// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from "vitest";
import { sendFile } from "@sharadox/file-web-library/file-send";

/** A stand-in for the browser's XMLHttpRequest that records what is sent and lets the test answer. */
class FakeRequest {
  static last: FakeRequest;
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown;
  status = 0;
  upload = {
    onprogress: null as ((event: { loaded: number; total: number; lengthComputable: boolean }) => void) | null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  aborted = false;
  constructor() {
    FakeRequest.last = this;
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
}

const original = globalThis.XMLHttpRequest;
afterEach(() => {
  globalThis.XMLHttpRequest = original;
});
const fake = () => (globalThis.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest);
const address = { url: "https://bucket.invalid/k", method: "PUT" as const, headers: { "content-type": "image/heic" } };
const file = new File(["abc"], "a.heic", { type: "image/heic" });

test("puts the file at the address with its headers, telling how far it has come", async () => {
  fake();
  const progress = vi.fn();
  const sent = sendFile(address, file, { onProgress: progress });
  const request = FakeRequest.last;
  expect([request.method, request.url, request.headers, request.body]).toEqual([
    "PUT",
    address.url,
    address.headers,
    file,
  ]);
  request.upload.onprogress!({ loaded: 1, total: 3, lengthComputable: true });
  request.upload.onprogress!({ loaded: 0, total: 0, lengthComputable: false });
  request.status = 200;
  request.onload!();
  expect(await sent).toBe(true);
  expect(progress.mock.calls).toEqual([[1, 3]]);
});

test("false when the storage refuses it, the network fails, or it is stopped", async () => {
  fake();
  const refused = sendFile(address, file);
  FakeRequest.last.status = 403;
  FakeRequest.last.onload!();
  expect(await refused).toBe(false);
  const failed = sendFile(address, file);
  FakeRequest.last.onerror!();
  expect(await failed).toBe(false);
  const controller = new AbortController();
  const stopped = sendFile(address, file, { signal: controller.signal });
  controller.abort();
  expect(await stopped).toBe(false);
  expect(FakeRequest.last.aborted).toBe(true);
});

test("a signal already stopped sends nothing", async () => {
  fake();
  FakeRequest.last = undefined as unknown as FakeRequest;
  expect(await sendFile(address, file, { signal: AbortSignal.abort() })).toBe(false);
  expect(FakeRequest.last).toBeUndefined();
});
