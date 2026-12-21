// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ToastProvider } from "@sharadox/interface-web-library/toast";
import { FileDrop } from "@sharadox/file-web-library/file-drop";
import type { FileDropProperties } from "@sharadox/file-web-library/file-drop/type";
import type { StoredFile } from "@sharadox/file-web-library/file-record/type";
import type { FileUploadOptions } from "@sharadox/file-web-library/file-upload/type";

afterEach(cleanup);

const WORDS = {
  title: "Add Photos",
  hint: "Drop photos or PDFs here, or choose them.",
  choose: "Choose Files",
  done: "Uploaded.",
  failed: "Something Went Wrong.",
  explain: (reason: string) => `Refused: ${reason}.`,
};
const address = { url: "https://bucket.invalid/k", method: "PUT" as const, headers: {} };
const stored = (name: string) => ({ fileId: name, key: name, originalName: name }) as StoredFile;

const drop = (properties: Partial<FileDropProperties> = {}) =>
  render(
    <ToastProvider label="Communications" dismissLabel="Dismiss">
      <FileDrop
        accept="image/jpeg,image/heic,application/pdf"
        words={WORDS}
        createUpload={async ({ fileName }) => ({ created: true, uploadId: fileName, address, expiresAt: new Date(0) })}
        completeUpload={async (uploadId) => ({ completed: true, file: stored(uploadId) })}
        {...properties}
      />
    </ToastProvider>,
  );
const photo = (name = "IMG_1.HEIC") => new File(["abc"], name, { type: "image/heic" });

test("a zone with its title, hint and a button that opens the file picker, which takes what is accepted", () => {
  drop({ multiple: true });
  expect(screen.getByRole("group", { name: "Add Photos" })).toBeTruthy();
  expect(screen.getByText("Drop photos or PDFs here, or choose them.")).toBeTruthy();
  const input = screen.getByLabelText("Choose Files", { selector: "input" }) as HTMLInputElement;
  expect([input.type, input.accept, input.multiple]).toEqual(["file", "image/jpeg,image/heic,application/pdf", true]);
  const click = vi.spyOn(input, "click");
  fireEvent.click(screen.getByRole("button", { name: "Choose Files" }));
  expect(click).toHaveBeenCalled();
});

test("each chosen file shows its progress while it goes, then is announced and handed over", async () => {
  let finish!: (sent: boolean) => void;
  const send = vi.fn(
    (_address: unknown, _file: Blob, { onProgress }: Parameters<NonNullable<FileUploadOptions["send"]>>[2]) =>
      new Promise<boolean>((resolve) => {
        onProgress?.(1, 4);
        finish = resolve;
      }),
  );
  const uploaded = vi.fn();
  drop({ send, onUploaded: uploaded });
  await act(async () =>
    fireEvent.change(screen.getByLabelText("Choose Files", { selector: "input" }), { target: { files: [photo()] } }),
  );
  const bar = screen.getByRole("progressbar", { name: "IMG_1.HEIC" });
  expect(bar.getAttribute("aria-valuenow")).toBe("25");
  await act(async () => finish(true));
  expect(uploaded).toHaveBeenCalledWith(stored("IMG_1.HEIC"));
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.getByText("Uploaded.")).toBeTruthy();
  expect((screen.getByLabelText("Choose Files", { selector: "input" }) as HTMLInputElement).value).toBe("");
});

test("files dropped on the zone are uploaded one after another; the zone shows when something is dragged over it", async () => {
  const sent: string[] = [];
  drop({ send: async (_address, file) => (sent.push((file as File).name), true) });
  const zone = screen.getByRole("group", { name: "Add Photos" });
  fireEvent.dragOver(zone, { dataTransfer: { files: [] } });
  expect(zone.getAttribute("data-dragging")).toBe("true");
  fireEvent.dragLeave(zone);
  expect(zone.getAttribute("data-dragging")).toBe("false");
  fireEvent.dragEnter(zone);
  expect(zone.getAttribute("data-dragging")).toBe("true");
  await act(async () => fireEvent.drop(zone, { dataTransfer: { files: [photo("a.heic"), photo("b.heic")] } }));
  expect(sent).toEqual(["a.heic", "b.heic"]);
  expect(zone.getAttribute("data-dragging")).toBe("false");
});

test("a refusal is explained, a failure said, and neither is handed over", async () => {
  const uploaded = vi.fn();
  drop({
    createUpload: async ({ fileName }) =>
      fileName === "broken.heic" ? Promise.reject(new Error("offline")) : { created: false, reason: "size" },
    onUploaded: uploaded,
  });
  const input = screen.getByLabelText("Choose Files", { selector: "input" });
  await act(async () => fireEvent.change(input, { target: { files: [photo("big.heic")] } }));
  expect(screen.getByText("Refused: size.")).toBeTruthy();
  await act(async () => fireEvent.change(input, { target: { files: [photo("broken.heic")] } }));
  expect(screen.getByText("Something Went Wrong.")).toBeTruthy();
  expect(uploaded).not.toHaveBeenCalled();
  expect(screen.queryByRole("progressbar")).toBeNull();
});

test("disabled: the button and the picker take nothing, and nothing dropped is uploaded", async () => {
  const createUpload = vi.fn();
  drop({ disabled: true, createUpload, className: "mine" });
  expect((screen.getByRole("button", { name: "Choose Files" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByLabelText("Choose Files", { selector: "input" }) as HTMLInputElement).disabled).toBe(true);
  const zone = screen.getByRole("group", { name: "Add Photos" });
  expect(zone.className).toContain("mine");
  fireEvent.dragOver(zone);
  expect(zone.getAttribute("data-dragging")).toBe("false");
  await act(async () => fireEvent.drop(zone, { dataTransfer: { files: [photo()] } }));
  expect(createUpload).not.toHaveBeenCalled();
});

test("a change without files does nothing", async () => {
  const createUpload = vi.fn();
  drop({ createUpload });
  const input = screen.getByLabelText("Choose Files", { selector: "input" });
  await act(async () => fireEvent.change(input, { target: { files: [] } }));
  await act(async () => fireEvent.change(input, { target: { files: null } }));
  expect(createUpload).not.toHaveBeenCalled();
});

test("files chosen while others are on their way each keep their own progress", async () => {
  const progress: ((loaded: number, total: number) => void)[] = [];
  const finish: ((sent: boolean) => void)[] = [];
  drop({
    send: (_address, _file, { onProgress }) =>
      new Promise<boolean>((resolve) => {
        progress.push(onProgress!);
        finish.push(resolve);
      }),
  });
  const input = screen.getByLabelText("Choose Files", { selector: "input" });
  await act(async () => fireEvent.change(input, { target: { files: [photo("a.heic")] } }));
  await act(async () => fireEvent.change(input, { target: { files: [photo("b.heic")] } }));
  await act(async () => progress[1]!(1, 2));
  expect(screen.getByRole("progressbar", { name: "a.heic" }).getAttribute("aria-valuenow")).toBe("0");
  expect(screen.getByRole("progressbar", { name: "b.heic" }).getAttribute("aria-valuenow")).toBe("50");
  await act(async () => finish.forEach((resolve) => resolve(true)));
  expect(screen.queryByRole("progressbar")).toBeNull();
});
