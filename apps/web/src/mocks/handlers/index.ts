import { adminHandlers } from "./admin";
import { authHandlers } from "./auth";
import { healthHandlers } from "./health";
import { learnHandlers } from "./learn";
import { settingsHandlers } from "./settings";

/** Every mock handler, shared by the browser worker and the Vitest server. */
export const handlers = [
  ...healthHandlers,
  ...authHandlers,
  ...settingsHandlers,
  ...adminHandlers,
  ...learnHandlers,
];
