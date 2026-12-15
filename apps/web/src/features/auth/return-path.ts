const base = "http://parlot.invalid";

/**
 * Accepts only relative same-origin app paths. Anything else, including
 * absolute URLs, protocol-relative paths and the login page, becomes `/`.
 */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.includes("\\")) return "/";
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return "/";
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return "/";
  }
  if (url.origin !== base) return "/";
  if (url.pathname === "/login") return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
