import { authHandlers } from "./auth";
import { healthHandlers } from "./health";

/** Every mock handler, shared by the browser worker and the Vitest server. */
export const handlers = [...healthHandlers, ...authHandlers];
