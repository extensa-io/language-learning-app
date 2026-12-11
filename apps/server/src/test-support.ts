import { createServer, connect, type Socket } from "node:net";
import { MongoClient } from "mongodb";
import type { LogDestination } from "./logger.ts";

/** Collects log lines in memory so tests can assert on what was written. */
export const captureLogs = (): LogDestination & {
  readonly text: () => string;
} => {
  const lines: string[] = [];
  return {
    write: (message: string) => {
      lines.push(message);
    },
    text: () => lines.join(""),
  };
};

export type StallingProxy = {
  readonly port: number;
  /** Stops forwarding in both directions while keeping every socket open. */
  readonly stall: () => void;
  readonly close: () => Promise<void>;
};

/**
 * A TCP proxy in front of a real server. After `stall()`, established connections
 * stay open but no bytes pass, like a server that stops answering mid-session.
 */
export const startStallingProxy = async (target: {
  host: string;
  port: number;
}): Promise<StallingProxy> => {
  let stalled = false;
  const sockets = new Set<Socket>();
  const track = (socket: Socket): void => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => sockets.delete(socket));
  };
  const server = createServer((client) => {
    const upstream = connect(target.port, target.host);
    track(client);
    track(upstream);
    client.on("data", (chunk) => {
      if (!stalled) upstream.write(chunk);
    });
    upstream.on("data", (chunk) => {
      if (!stalled) client.write(chunk);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string")
    throw new Error("proxy has no TCP address");
  return {
    port: address.port,
    stall: () => {
      stalled = true;
    },
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
    },
  };
};

/**
 * The first host of a connection string, parsed by the driver so multi-host strings
 * work. Returns null for `mongodb+srv` (hosts come from DNS) or socket paths.
 */
export const firstMongoHost = (
  uri: string,
): { host: string; port: number } | null => {
  const options = new MongoClient(uri).options;
  if (options.srvHost !== undefined) return null;
  const first = options.hosts[0];
  if (first?.host === undefined) return null;
  return { host: first.host, port: first.port ?? 27017 };
};
