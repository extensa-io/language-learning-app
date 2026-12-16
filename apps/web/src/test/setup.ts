import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { resetMockUsers } from "@/mocks/admin-store";
import { resetMockAccounts } from "@/mocks/account-store";
import { resetMockLearning } from "@/mocks/learn-store";
import { resetMockLibrary } from "@/mocks/library-store";
import { resetMockSession } from "@/mocks/session-store";
import { server } from "@/mocks/server";
import { resetUnauthenticatedState } from "@/lib/unauthenticated";
import { installMatchMedia, viewports } from "./match-media";

// Node-environment files (such as the production bundle test) have no DOM.
const hasDom = typeof window !== "undefined";

// jsdom gaps that Radix primitives touch.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
if (hasDom) {
  globalThis.ResizeObserver = ResizeObserverStub;
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = function releasePointerCapture() {};
}

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  if (hasDom) installMatchMedia({ width: viewports.phone });
});

afterEach(() => {
  server.resetHandlers();
  resetMockSession();
  resetMockAccounts();
  resetMockUsers();
  resetMockLearning();
  resetMockLibrary();
  resetUnauthenticatedState();
  if (!hasDom) return;
  cleanup();
  window.localStorage.clear();
  document.documentElement.className = "";
});
