import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { envErrorMessage, parseEnv } from "./env.ts";

const secret = "s3cret-value-never-logged";
const masterKey = randomBytes(96);

const valid = {
  MONGODB_URI: `mongodb://app:${secret}@localhost:27017/?directConnection=true`,
  MONGODB_DB: "parlot",
  APP_ORIGIN: "http://localhost:5173",
  LEMMATIZER_URL: "http://localhost:8001",
  LEMMATIZER_TOKEN: secret,
  SESSION_SECRET: `${secret}-padded-to-32-chars`,
  CSFLE_LOCAL_MASTER_KEY: masterKey.toString("base64"),
  AWS_ACCESS_KEY_ID: "AKIAIOSFODNN7EXAMPLE",
  AWS_SECRET_ACCESS_KEY: `${secret}-aws-secret-access-key`,
  AWS_REGION: "us-east-1",
  LOG_LEVEL: "info",
};

const parsedValid = { ...valid, CSFLE_LOCAL_MASTER_KEY: masterKey };

const without = (name: keyof typeof valid) => {
  const copy: Record<string, string> = { ...valid };
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- test helper removes one known key
  delete copy[name];
  return copy;
};

describe("parseEnv", () => {
  it("accepts a valid environment", () => {
    expect(parseEnv(valid)).toStrictEqual({ ok: true, value: parsedValid });
  });

  it("defaults LOG_LEVEL to info", () => {
    const result = parseEnv(without("LOG_LEVEL"));
    expect(result.ok && result.value.LOG_LEVEL).toBe("info");
  });

  it.each([
    "MONGODB_URI",
    "MONGODB_DB",
    "APP_ORIGIN",
    "LEMMATIZER_URL",
    "LEMMATIZER_TOKEN",
    "SESSION_SECRET",
    "CSFLE_LOCAL_MASTER_KEY",
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_REGION",
  ] as const)("fails when %s is missing", (name) => {
    expect(parseEnv(without(name))).toStrictEqual({
      ok: false,
      error: { invalid: [name] },
    });
  });

  it.each([
    ["MONGODB_URI", `https://${secret}@example.com`],
    ["MONGODB_URI", "mongodb://"],
    ["MONGODB_URI", `mongodb://${secret}@host:notaport`],
    ["MONGODB_DB", `bad/${secret}`],
    ["APP_ORIGIN", `not-a-url-${secret}`],
    ["APP_ORIGIN", `ftp://${secret}.example.com`],
    ["LEMMATIZER_URL", `nope-${secret}`],
    ["LEMMATIZER_TOKEN", ""],
    ["SESSION_SECRET", secret],
    ["LOG_LEVEL", `loud-${secret}`],
    ["CSFLE_LOCAL_MASTER_KEY", Buffer.from(secret).toString("base64")],
    ["CSFLE_LOCAL_MASTER_KEY", `${secret} not base64`],
    ["AWS_ACCESS_KEY_ID", "short"],
    ["AWS_SECRET_ACCESS_KEY", ""],
    ["AWS_REGION", `us-${secret}`],
    ["AWS_REGION", "US-EAST-1"],
  ] as const)("fails when %s is malformed", (name, value) => {
    expect(parseEnv({ ...valid, [name]: value })).toStrictEqual({
      ok: false,
      error: { invalid: [name] },
    });
  });

  it("rejects a LEMMATIZER_TOKEN shorter than 16 characters without echoing it", () => {
    const short = "short-secret-15";
    const result = parseEnv({ ...valid, LEMMATIZER_TOKEN: short });
    expect(result).toStrictEqual({
      ok: false,
      error: { invalid: ["LEMMATIZER_TOKEN"] },
    });
    expect(JSON.stringify(result)).not.toContain(short);
  });

  it("accepts a LEMMATIZER_TOKEN of exactly 16 characters", () => {
    const token = "sixteen-chars-ok";
    const result = parseEnv({ ...valid, LEMMATIZER_TOKEN: token });
    expect(result.ok && result.value.LEMMATIZER_TOKEN).toBe(token);
  });

  it("never includes values in the result or message", () => {
    const result = parseEnv({
      MONGODB_URI: `https://${secret}`,
      MONGODB_DB: `bad/${secret}`,
      APP_ORIGIN: secret,
      LEMMATIZER_URL: secret,
      LOG_LEVEL: secret,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(JSON.stringify(result)).not.toContain(secret);
    const message = envErrorMessage(result.error);
    expect(message).not.toContain(secret);
    expect(message).toBe(
      "Missing or invalid environment variables: MONGODB_URI, MONGODB_DB, APP_ORIGIN, LEMMATIZER_URL, LEMMATIZER_TOKEN, SESSION_SECRET, CSFLE_LOCAL_MASTER_KEY, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, LOG_LEVEL",
    );
  });
});
