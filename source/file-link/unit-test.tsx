// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ComponentProps } from "react";
import { FileLink } from "@sharadox/file-web-library/file-link";

const prefetch = vi.fn();
vi.mock("next/link", () => ({
  default: ({ prefetch: given, ...properties }: ComponentProps<"a"> & { prefetch?: boolean }) => {
    prefetch(given);
    return <a {...properties} />;
  },
}));
afterEach(cleanup);

test("a stored file's link, never prefetched", () => {
  render(
    <FileLink href="/file/f1.pdf" className="button">
      PDF
    </FileLink>,
  );
  const link = screen.getByRole("link", { name: "PDF" });
  expect(link.getAttribute("href")).toBe("/file/f1.pdf");
  expect(link.getAttribute("class")).toBe("button");
  expect(prefetch).toHaveBeenCalledWith(false);
});
