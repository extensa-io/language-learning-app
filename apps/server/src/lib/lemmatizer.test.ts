import { createServer, type IncomingMessage, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { lemmatizePath } from "@parlot/contracts";
import { createLemmatizerClient } from "./lemmatizer.ts";

const token = "lemmatizer-test-token-0123456789";
const valid = {
  tokens: [
    {
      text: "Tuvimos",
      lemma: "tener",
      pos: "VERB",
      start: 0,
      end: 7,
      isAlpha: true,
      isPunct: false,
    },
    {
      text: ".",
      lemma: ".",
      pos: "PUNCT",
      start: 7,
      end: 8,
      isAlpha: false,
      isPunct: true,
    },
  ],
  sentences: [{ start: 0, end: 8 }],
};

type Seen = { method?: string; url?: string; auth?: string; body: unknown };
let seen: Seen[] = [];
let reply: { status: number; body: string } = {
  status: 200,
  body: JSON.stringify(valid),
};

const readBody = async (request: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
};

let server: Server;
let baseUrl = "";

beforeAll(async () => {
  server = createServer((request, response) => {
    void readBody(request).then((body) => {
      seen.push({
        ...(request.method === undefined ? {} : { method: request.method }),
        ...(request.url === undefined ? {} : { url: request.url }),
        ...(request.headers.authorization === undefined
          ? {}
          : { auth: request.headers.authorization }),
        body,
      });
      response.writeHead(reply.status, { "content-type": "application/json" });
      response.end(reply.body);
    });
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string")
    throw new Error("no TCP address");
  baseUrl = `http://127.0.0.1:${String(address.port)}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve();
    });
  });
});

beforeEach(() => {
  seen = [];
  reply = { status: 200, body: JSON.stringify(valid) };
});

const client = () => createLemmatizerClient({ url: baseUrl, token });

describe("lemmatizer client", () => {
  it("posts the text with the bearer token and parses a valid response", async () => {
    const result = await client().lemmatize("es-ES", "Tuvimos.");
    expect(result).toStrictEqual({ ok: true, value: valid });
    expect(seen).toStrictEqual([
      {
        method: "POST",
        url: lemmatizePath,
        auth: `Bearer ${token}`,
        body: { language: "es-ES", text: "Tuvimos." },
      },
    ]);
  });

  it.each([401, 413, 422, 500])("fails on status %i", async (status) => {
    reply = { status, body: JSON.stringify({ detail: "no" }) };
    expect(await client().lemmatize("es-ES", "Hola")).toStrictEqual({
      ok: false,
      error: { code: "lemmatizer_unavailable", reason: "status", status },
    });
  });

  it.each([
    ["a body failing the schema", JSON.stringify({ tokens: [{ text: "x" }] })],
    [
      "an inverted span",
      JSON.stringify({
        ...valid,
        tokens: [{ ...valid.tokens[0], start: 5, end: 2 }],
      }),
    ],
    ["a non-JSON body", "<html>Bad gateway</html>"],
  ])("fails on %s", async (_name, body) => {
    reply = { status: 200, body };
    expect(await client().lemmatize("es-ES", "Hola")).toStrictEqual({
      ok: false,
      error: { code: "lemmatizer_unavailable", reason: "invalid_response" },
    });
  });

  it("keeps a status failure when the error body cannot be cancelled", async () => {
    const errored = createLemmatizerClient({
      url: baseUrl,
      token,
      fetch: () =>
        Promise.resolve(
          new Response(
            new ReadableStream({
              start(controller) {
                controller.error(new Error("broken body"));
              },
            }),
            { status: 503 },
          ),
        ),
    });
    expect(await errored.lemmatize("es-ES", "Hola")).toStrictEqual({
      ok: false,
      error: { code: "lemmatizer_unavailable", reason: "status", status: 503 },
    });
  });

  it("fails when the lemmatizer is unreachable", async () => {
    const unreachable = createLemmatizerClient({
      url: "http://127.0.0.1:9",
      token,
    });
    expect(await unreachable.lemmatize("es-ES", "Hola")).toStrictEqual({
      ok: false,
      error: { code: "lemmatizer_unavailable", reason: "network" },
    });
  });

  it("fails with a timeout when the lemmatizer is too slow", async () => {
    const slow = createLemmatizerClient({
      url: baseUrl,
      token,
      timeoutMs: 20,
      fetch: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    });
    expect(await slow.lemmatize("es-ES", "Hola")).toStrictEqual({
      ok: false,
      error: { code: "lemmatizer_unavailable", reason: "timeout" },
    });
  });

  it("refuses text the contract does not allow before calling", async () => {
    await expect(client().lemmatize("es-ES", "")).rejects.toThrow();
    expect(seen).toStrictEqual([]);
  });
});
