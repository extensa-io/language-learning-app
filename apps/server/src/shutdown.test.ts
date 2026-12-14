import { describe, expect, it } from "vitest";
import { createShutdown } from "./shutdown.ts";

const deferred = () => {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe("createShutdown", () => {
  it("runs once and makes every caller wait for database cleanup", async () => {
    const order: string[] = [];
    const database = deferred();
    let serverCalls = 0;
    let databaseCalls = 0;
    const shutdown = createShutdown({
      closeServer: async () => {
        serverCalls += 1;
        order.push("server");
        await Promise.resolve();
      },
      closeDatabase: async () => {
        databaseCalls += 1;
        order.push("database");
        await database.promise;
        order.push("database closed");
      },
    });

    const first = shutdown();
    const second = shutdown();
    let secondSettled = false;
    void second.then(() => {
      secondSettled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(secondSettled).toBe(false);

    database.resolve();
    await expect(Promise.all([first, second])).resolves.toStrictEqual([
      true,
      true,
    ]);
    expect(order).toStrictEqual(["server", "database", "database closed"]);
    expect([serverCalls, databaseCalls]).toStrictEqual([1, 1]);
  });

  it("still closes the database when closing the server fails", async () => {
    let databaseClosed = false;
    const shutdown = createShutdown({
      closeServer: () => Promise.reject(new Error("close failed")),
      closeDatabase: async () => {
        await Promise.resolve();
        databaseClosed = true;
      },
    });
    await expect(shutdown()).resolves.toBe(false);
    expect(databaseClosed).toBe(true);
  });

  it("reports failure when closing the database fails", async () => {
    const shutdown = createShutdown({
      closeServer: () => Promise.resolve(),
      closeDatabase: () => Promise.reject(new Error("close failed")),
    });
    await expect(shutdown()).resolves.toBe(false);
  });
});
