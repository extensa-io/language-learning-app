import { MongoClient } from "mongodb";

const clients = new Map<string, MongoClient>();

/**
 * Returns the process-wide client for `uri`, creating it on first use.
 * The driver connects lazily on the first operation.
 */
export const getClient = (uri: string): MongoClient => {
  const existing = clients.get(uri);
  if (existing) return existing;
  const client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5_000,
  });
  clients.set(uri, client);
  return client;
};

/** Closes every cached client. Used on shutdown and in tests. */
export const closeClients = async (): Promise<void> => {
  const open = [...clients.values()];
  clients.clear();
  await Promise.all(open.map((client) => client.close()));
};
