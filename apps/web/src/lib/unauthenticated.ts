type Handler = () => void;

let handler: Handler | null = null;
let signedIn = false;
let expired = false;

/**
 * Registers the single app-level reaction to a lost session and returns its
 * unregister function.
 */
export function registerUnauthenticatedHandler(next: Handler): () => void {
  handler = next;
  return () => {
    if (handler === next) handler = null;
  };
}

/** Called once a response proves a user is signed in, so a later 401 means the session was lost. */
export function markSignedIn(): void {
  signedIn = true;
  expired = false;
}

export function markSignedOut(): void {
  signedIn = false;
}

/** Fires the handler at most once per signed-in session. */
export function notifyUnauthenticated(): void {
  if (!signedIn || handler === null) return;
  signedIn = false;
  expired = true;
  handler();
}

/** True after a session was lost mid-use, until someone signs in again. */
export function wasSessionExpired(): boolean {
  return expired;
}

export function resetUnauthenticatedState(): void {
  signedIn = false;
  expired = false;
}
