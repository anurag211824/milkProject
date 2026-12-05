import pg from "pg";

export interface MappedPgError {
  status: 400 | 409 | 422;
  message: string;
}

/** Central mapping of Postgres error codes to HTTP responses. SQL text is never exposed. */
const PG_ERROR_MAP: Readonly<Record<string, MappedPgError>> = {
  "23505": { status: 409, message: "A record with these details already exists" },
  "23503": { status: 409, message: "This record is linked to other records or refers to a record that does not exist" },
  "23P01": { status: 409, message: "This overlaps with an existing record" },
  "23514": { status: 422, message: "The values break a business rule" },
  "23502": { status: 422, message: "A required value is missing" },
  "22P02": { status: 400, message: "A value has the wrong format" },
  "22003": { status: 422, message: "A number is too large" },
  "22001": { status: 422, message: "A text value is too long" },
};

export function isPgError(error: unknown): error is pg.DatabaseError {
  return error instanceof pg.DatabaseError;
}

export function mapPgError(error: unknown): MappedPgError | undefined {
  if (!isPgError(error) || error.code === undefined) return undefined;
  return PG_ERROR_MAP[error.code];
}
