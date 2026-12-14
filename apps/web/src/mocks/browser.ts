/// <reference types="msw/vite/client" />
import { handlers } from "./handlers";

/** Starts the MSW browser worker. Import dynamically, only in development builds. */
export async function startMockWorker(): Promise<void> {
  const { network } = await import("virtual:msw");
  network.configure({ handlers });
  await network.enable();
}
