import type { FieldError } from "@milk/shared";

export type ApiErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 503;

/** An error that is safe to show to API clients. */
export class ApiError extends Error {
  readonly status: ApiErrorStatus;
  readonly errors: FieldError[] | undefined;

  constructor(status: ApiErrorStatus, message: string, errors?: FieldError[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }

  static badRequest(message = "The request is not valid", errors?: FieldError[]): ApiError {
    return new ApiError(400, message, errors);
  }

  static unauthorized(message = "Please sign in to continue"): ApiError {
    return new ApiError(401, message);
  }

  static forbidden(message = "You do not have permission to do this"): ApiError {
    return new ApiError(403, message);
  }

  static notFound(message = "Not found"): ApiError {
    return new ApiError(404, message);
  }

  static conflict(message: string): ApiError {
    return new ApiError(409, message);
  }

  static unprocessable(message: string, errors?: FieldError[]): ApiError {
    return new ApiError(422, message, errors);
  }
}
