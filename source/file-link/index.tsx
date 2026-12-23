import Link from "next/link";
import type { ButtonLinkProperties } from "@sharadox/interface-web-library/button/type";

/**
 * A link to a stored file (`/file/<id>.pdf`, a document to download): next/link's `Link` that never prefetches, as
 * the file answers with a redirect to storage that Next.js' prefetch can't follow (CORS); for interface-web-library's
 * `Button` `link`, or anywhere a link to a file is drawn.
 *
 * @example
 * <Button href="/file/018f….pdf" link={FileLink}>PDF</Button>
 */
export function FileLink(properties: ButtonLinkProperties) {
  return <Link {...properties} prefetch={false} />;
}
