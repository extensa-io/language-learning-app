type Handler = () => void;

let handler: Handler | null = null;
let signedIn = false;
let expired = false;
let generation = 0;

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
/** Advances the generation only when a new session begins, not on same-session refreshes. */
export function markSignedIn(): void {
  if (!signedIn) generation += 1;
  signedIn = true;
  expired = false;
}

export function markSignedOut(): void {
  if (signedIn) generation += 1;
  signedIn = false;
}

export function currentSessionGeneration(): number {
  return generation;
}

/**
 * Fires the handler at most once per signed-in session. `startedIn` is the
 * generation when the request began, so a late 401 from an earlier session
 * cannot expire a newer one.
 */
export function notifyUnauthenticated(startedIn: number): void {
  if (startedIn !== generation || !signedIn || handler === null) return;
  signedIn = false;
  expired = true;
  handler();
}

/** True after a session was lost mid-use, until someone signs in again. */
export function wasSessionExpired(): boolean {
  return expired;
}

export function resetUnauthenticatedState(): void {
  generation += 1;
  signedIn = false;
  expired = false;
}
