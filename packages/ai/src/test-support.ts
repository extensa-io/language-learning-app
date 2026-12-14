import type { AiProvider } from "@parlot/contracts";
import type { FetchFunction } from "./providers.ts";

export type RecordedCall = {
  readonly url: string;
  readonly headers: Headers;
  readonly body: unknown;
};

type Reply = (call: RecordedCall, signal?: AbortSignal) => Promise<Response>;

/** A fetch stub that records each request and answers with `reply`. */
export const stubFetch = (reply: Reply) => {
  const calls: RecordedCall[] = [];
  const fetch: FetchFunction = async (input, init) => {
    const url =
      input instanceof Request
        ? input.url
        : input instanceof URL
          ? input.href
          : input;
    const raw = init?.body;
    const call = {
      url,
      headers: new Headers(init?.headers),
      body: typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw,
    };
    calls.push(call);
    return reply(call, init?.signal ?? undefined);
  };
  return { fetch, calls };
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** Provider answers carrying `text` as the model's output, in each wire format. */
export const modelText: Record<AiProvider, (text: string) => Response> = {
  openai: (text) =>
    json({
      id: "resp_test",
      object: "response",
      created_at: 1_765_000_000,
      status: "completed",
      model: "gpt-6-luna",
      output: [
        {
          type: "message",
          id: "msg_test",
          status: "completed",
          role: "assistant",
          content: [{ type: "output_text", text, annotations: [] }],
        },
      ],
      usage: { input_tokens: 20, output_tokens: 6, total_tokens: 26 },
    }),
  anthropic: (text) =>
    json({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-haiku-5-5",
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 20, output_tokens: 6 },
    }),
  bedrock: (text) =>
    json({
      output: { message: { role: "assistant", content: [{ text }] } },
      stopReason: "end_turn",
      usage: { inputTokens: 20, outputTokens: 6, totalTokens: 26 },
    }),
};

export const providerOf = (url: string): AiProvider => {
  const host = new URL(url).host;
  if (host === "api.openai.com") return "openai";
  if (host === "api.anthropic.com") return "anthropic";
  if (host.startsWith("bedrock-runtime.")) return "bedrock";
  throw new Error(`Unexpected provider host ${host}`);
};

/** Answers every provider with the same model text. */
export const answerWith = (text: string) =>
  stubFetch((call) => Promise.resolve(modelText[providerOf(call.url)](text)));

export const errorResponse = (status: number, body: unknown): Response =>
  json(body, status);
