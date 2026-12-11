import { randomUUID } from "node:crypto";

/** Connection string for the local atlas-local test instance. */
export const testDatabaseUri = (): string =>
  process.env["MONGODB_URI_TEST"] ??
  "mongodb://localhost:27017/?directConnection=true";

/** A database name unique to one test run, so concurrent runs never share data. */
export const uniqueTestDatabaseName = (prefix: string): string =>
  `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
