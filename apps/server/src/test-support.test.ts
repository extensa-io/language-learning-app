import { describe, expect, it } from "vitest";
import { firstMongoHost } from "./test-support.ts";

describe("firstMongoHost", () => {
  it.each([
    ["mongodb://localhost:27017/?directConnection=true", "localhost", 27017],
    ["mongodb://db.internal/app", "db.internal", 27017],
    [
      "mongodb://user:pass@host-a:27018,host-b:27019/app?replicaSet=rs0",
      "host-a",
      27018,
    ],
  ])("parses %s", (uri, host, port) => {
    expect(firstMongoHost(uri)).toStrictEqual({ host, port });
  });

  it("returns null for SRV strings", () => {
    expect(firstMongoHost("mongodb+srv://cluster0.example.net/")).toBeNull();
  });
});
