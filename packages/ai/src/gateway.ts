import type { AiProvider, Result } from "@parlot/contracts";
import { err, ok } from "@parlot/contracts";
import {
  APICallError,
  generateText,
  JSONParseError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  RetryError,
  type JSONValue,
  TypeValidationError,
} from "ai";
import { z } from "zod";
import { modelFor, type ChatTask } from "./models.ts";
import {
  glossInputSchema,
  glossPrompt,
  type GlossInput,
  type GlossOutput,
} from "./prompts/gloss.ts";
import { pingPrompt, type PingOutput } from "./prompts/ping.ts";
import {
  bedrockCredentialsSchema,
  languageModelFor,
  type FetchFunction,
} from "./providers.ts";
import {
  keyContextSchema,
  resolveCredential,
  type KeyContext,
} from "./resolve.ts";

export const gatewayOptionsSchema = z.strictObject({
  bedrock: bedrockCredentialsSchema,
  maxRetries: z.number().int().min(0).max(5).default(1),
  timeoutMs: z.number().int().positive().max(120_000).default(20_000),
});

export type GatewayOptions = z.input<typeof gatewayOptionsSchema>;

export type GatewayDeps = GatewayOptions & {
  /** HTTP client for every provider call; tests stub providers here. */
  readonly fetch?: FetchFunction;
  /** Monotonic clock in milliseconds, used for latency. */
  readonly now?: () => number;
};

/** Where a successful call's credential came from, as in the AI test contract. */
export type TaskSuccess<T> = (
  | { readonly source: "byok"; readonly provider: "openai" | "anthropic" }
  | { readonly source: "shared"; readonly provider: "bedrock" }
) & {
  readonly model: string;
  readonly latencyMs: number;
  readonly output: T;
};

export type ProviderErrorReason = "call_failed" | "timeout" | "invalid_output";

/**
 * Expected gateway failures. These carry no provider message, request, or response
 * text, so neither keys nor model output can leak through them.
 */
export type GatewayError =
  | { readonly code: "needs_api_key" }
  | {
      readonly code: "provider_error";
      readonly reason: ProviderErrorReason;
      readonly provider: AiProvider;
      readonly model: string;
      /** HTTP status from the provider, when it answered with one. */
      readonly status?: number;
    };

export type TaskResult<T> = Result<TaskSuccess<T>, GatewayError>;

export type Gateway = {
  /** Checks that the user's resolved credential can reach a model. */
  readonly ping: (context: KeyContext) => Promise<TaskResult<PingOutput>>;
  /** English glosses for up to 50 lemmas of one language. */
  readonly gloss: (
    context: KeyContext,
    input: GlossInput,
  ) => Promise<TaskResult<GlossOutput>>;
};

type ChatPrompt<T> = {
  readonly task: ChatTask;
  readonly system: string;
  readonly prompt: string;
  readonly maxOutputTokens: number;
  readonly providerOptions?: Record<string, Record<string, JSONValue>>;
  readonly outputSchema: z.ZodType<T>;
};

const failureReason = (
  error: unknown,
  signal: AbortSignal,
): { reason: ProviderErrorReason; status?: number } => {
  if (signal.aborted) return { reason: "timeout" };
  // Exhausted retries wrap the provider's last error.
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(cause) && cause.statusCode !== undefined) {
    return { reason: "call_failed", status: cause.statusCode };
  }
  return { reason: "call_failed" };
};

/**
 * The only code that calls a model API. Every task resolves the credential first,
 * calls the provider with structured output, and parses the result with the task's
 * Zod schema before returning it.
 */
export const createGateway = (deps: GatewayDeps): Gateway => {
  const { fetch, now = () => performance.now(), ...rest } = deps;
  const options = gatewayOptionsSchema.parse(rest);

  const run = async <T>(
    chat: ChatPrompt<T>,
    rawContext: KeyContext,
  ): Promise<TaskResult<T>> => {
    const context = keyContextSchema.parse(rawContext);
    const credential = resolveCredential(context);
    if (!credential) return err({ code: "needs_api_key" });

    const model = modelFor(chat.task, credential.provider);
    const failure = (
      reason: ProviderErrorReason,
      status?: number,
    ): TaskResult<T> =>
      err({
        code: "provider_error",
        reason,
        provider: credential.provider,
        model,
        ...(status === undefined ? {} : { status }),
      });

    const signal = AbortSignal.timeout(options.timeoutMs);
    const started = now();
    let output: unknown;
    try {
      const result = await generateText({
        model: languageModelFor(credential, model, {
          bedrock: options.bedrock,
          fetch,
        }),
        instructions: chat.system,
        prompt: chat.prompt,
        maxOutputTokens: chat.maxOutputTokens,
        ...(chat.providerOptions
          ? { providerOptions: chat.providerOptions }
          : {}),
        output: Output.object({ schema: chat.outputSchema }),
        maxRetries: options.maxRetries,
        abortSignal: signal,
      });
      output = result.output;
    } catch (error) {
      if (!signal.aborted && isOutputError(error)) {
        return failure("invalid_output");
      }
      const { reason, status } = failureReason(error, signal);
      return failure(reason, status);
    }

    const parsed = chat.outputSchema.safeParse(output);
    if (!parsed.success) return failure("invalid_output");

    const latencyMs = Math.max(0, Math.round(now() - started));
    const base = { model, latencyMs, output: parsed.data };
    return ok(
      credential.source === "byok"
        ? { ...base, source: "byok", provider: credential.provider }
        : { ...base, source: "shared", provider: "bedrock" },
    );
  };

  return {
    ping: (context) => run(pingPrompt, context),
    gloss: (context, input) =>
      run(glossPrompt(glossInputSchema.parse(input)), context),
  };
};

/** Errors the AI SDK raises when the model answered but not with a valid object. */
const isOutputError = (error: unknown): boolean =>
  NoObjectGeneratedError.isInstance(error) ||
  NoOutputGeneratedError.isInstance(error) ||
  JSONParseError.isInstance(error) ||
  TypeValidationError.isInstance(error);
