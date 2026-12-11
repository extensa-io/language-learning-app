import { MongoClient } from "mongodb";
import { z } from "zod";

/**
 * True when the driver accepts `uri` as a connection string. Constructing a client
 * only parses the string; no connection or DNS lookup happens until first use.
 */
export const isMongoUri = (uri: string): boolean => {
  if (!/^mongodb(\+srv)?:\/\//.test(uri)) return false;
  try {
    new MongoClient(uri);
    return true;
  } catch {
    return false;
  }
};

/** Zod schema for a MongoDB connection string, validated with the driver's own parser. */
export const mongoUriSchema = z.string().refine(isMongoUri);
