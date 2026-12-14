import type { MockUserKey } from "./fixtures/auth";

/** `undefined` means "not decided yet": the first read applies `?user=`. */
let current: MockUserKey | null | undefined;

function userFromPage(): MockUserKey {
  const search = typeof location === "undefined" ? "" : location.search;
  return new URLSearchParams(search).get("user") === "admin"
    ? "admin"
    : "learner";
}

/** Who the mock server considers signed in. Mock mode starts as a learner. */
export function getMockSession(): MockUserKey | null {
  if (current === undefined) current = userFromPage();
  return current;
}

export function setMockSession(user: MockUserKey | null): void {
  current = user;
}

/** In-memory only: a page reload or a test reset starts over. */
export function resetMockSession(): void {
  current = undefined;
}
