import { describe, expect, it } from "vitest";
import {
  defaultTestDatabaseUri,
  parseTestDatabaseUri,
} from "./test-database.ts";
import { isMongoUri } from "./uri.ts";

describe("isMongoUri", () => {
  it.each([
    "mongodb://localhost:27017/?directConnection=true",
    "mongodb://user:pass@host-a:27017,host-b:27018/app?replicaSet=rs0",
    "mongodb+srv://user:pass@cluster0.example.mongodb.net/?retryWrites=true",
  ])("accepts %s", (uri) => {
    expect(isMongoUri(uri)).toBe(true);
  });

  it.each([
    "",
    "mongodb://",
    "mongodb+srv://",
    "mongodb+srv://host-a,host-b.example.net/",
    "mongodb://localhost:notaport",
    "postgres://localhost:5432",
    "localhost:27017",
  ])("rejects %j", (uri) => {
    expect(isMongoUri(uri)).toBe(false);
  });
});

describe("parseTestDatabaseUri", () => {
  it("defaults when MONGODB_URI_TEST is absent", () => {
    expect(parseTestDatabaseUri({})).toStrictEqual({
      ok: true,
      value: defaultTestDatabaseUri,
    });
  });

  it("uses a valid MONGODB_URI_TEST", () => {
    const uri = "mongodb://localhost:27018/?directConnection=true";
    expect(parseTestDatabaseUri({ MONGODB_URI_TEST: uri })).toStrictEqual({
      ok: true,
      value: uri,
    });
  });

  it.each(["", "mongodb://", "not-a-uri"])(
    "rejects MONGODB_URI_TEST=%j instead of falling back",
    (value) => {
      expect(parseTestDatabaseUri({ MONGODB_URI_TEST: value })).toStrictEqual({
        ok: false,
        error: "MONGODB_URI_TEST",
      });
    },
  );
});
