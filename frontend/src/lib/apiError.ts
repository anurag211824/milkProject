import { errorEnvelopeSchema } from "@milk/shared";
import { isAxiosError } from "axios";

/** A normalised API failure: HTTP status, a message people can read, and per-field errors. */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Readonly<Record<string, string>>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
}

/** Converts anything thrown by Axios (or our own code) into an ApiError. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isAxiosError(error)) {
    if (!error.response) {
      return new ApiError(0, "Cannot reach the server. Check the internet connection and try again.");
    }
    const parsed = errorEnvelopeSchema.safeParse(error.response.data);
    if (parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const item of parsed.data.errors ?? []) fieldErrors[item.path] ??= item.message;
      return new ApiError(error.response.status, parsed.data.message, fieldErrors);
    }
    return new ApiError(error.response.status, "The server sent an unexpected answer. Please try again.");
  }
  if (error instanceof Error) return new ApiError(-1, error.message);
  return new ApiError(-1, "Something went wrong. Please try again.");
}
