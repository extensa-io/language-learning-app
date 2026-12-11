/** Exceptional failure carrying a user-safe message. */
export class AppError extends Error {
  override name = "AppError";
}
