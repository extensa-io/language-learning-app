import { setupServer } from "msw/node";
import { handlers } from "./handlers";

/** MSW server for Vitest, using the same handlers as the browser. */
export const server = setupServer(...handlers);
