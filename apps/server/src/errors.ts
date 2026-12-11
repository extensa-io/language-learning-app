import {
  errorHttpStatus,
  internalErrorMessage,
  type ApiError,
  type ErrorCode,
} from "@parlot/contracts";

/**
 * An exceptional failure. `message` is shown to the user; `cause` is internal and
 * only ever logged.
 */
export class AppError extends Error {
  override readonly name = "AppError";
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.code = code;
  }
}

export type ErrorReply = { readonly status: number; readonly body: ApiError };

export const notFoundMessage = "Not found.";
export const invalidRequestMessage = "The request is invalid.";

const reply = (code: ErrorCode, message: string): ErrorReply => ({
  status: errorHttpStatus[code],
  body: { code, message },
});

const clientErrorStatus = (error: unknown): number | null => {
  if (typeof error !== "object" || error === null) return null;
  if (!("statusCode" in error) || typeof error.statusCode !== "number")
    return null;
  return error.statusCode >= 400 && error.statusCode < 500
    ? error.statusCode
    : null;
};

/**
 * Maps any thrown value to a safe status and body. Only `AppError` messages reach
 * the client; framework request errors become `validation_error`, everything else
 * `internal_error` with the fixed message.
 */
export const toErrorReply = (error: unknown): ErrorReply => {
  if (error instanceof AppError) return reply(error.code, error.message);
  if (clientErrorStatus(error) === 404)
    return reply("not_found", notFoundMessage);
  if (clientErrorStatus(error) !== null)
    return reply("validation_error", invalidRequestMessage);
  return reply("internal_error", internalErrorMessage);
};
