import { HttpResponse } from "msw";

/** A JSON response for any value, including deliberately invalid fixtures typed `unknown`. */
export function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new HttpResponse(JSON.stringify(body), {
    ...init,
    headers: { "Content-Type": "application/json" },
  });
}
