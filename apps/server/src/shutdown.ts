const succeeds = async (step: () => Promise<void>): Promise<boolean> => {
  try {
    await step();
    return true;
  } catch {
    return false;
  }
};

/**
 * Builds an idempotent shutdown: every caller awaits the same run, the database is
 * closed after the server even if closing the server fails, and the result is true
 * only when both steps succeeded.
 */
export const createShutdown = (steps: {
  readonly closeServer: () => Promise<void>;
  readonly closeDatabase: () => Promise<void>;
}): (() => Promise<boolean>) => {
  let running: Promise<boolean> | undefined;
  const run = async (): Promise<boolean> => {
    const server = await succeeds(steps.closeServer);
    const database = await succeeds(steps.closeDatabase);
    return server && database;
  };
  return () => {
    running ??= run();
    return running;
  };
};
