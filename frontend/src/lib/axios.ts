import { envelopeSchema, loginResultSchema, paginationSchema, type Pagination } from "@milk/shared";
import axios, { type AxiosRequestConfig } from "axios";
import { z } from "zod";
import { toApiError } from "./apiError";
import { endSession, getAccessToken, setAccessToken } from "./session";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Set on the retried request so a second 401 does not loop. */
    retriedAfterRefresh?: boolean;
    /** Auth calls handle 401 themselves. */
    skipAuthRefresh?: boolean;
  }
}

export const http = axios.create({ baseURL: "/api/v1", withCredentials: true, timeout: 20_000 });

/** 32 random hex characters. getRandomValues also works on plain-http LAN addresses, unlike randomUUID. */
function newIdempotencyKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

http.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  // Every save carries a key, and a retry of the same request object keeps it, so the server never saves twice.
  if (config.method === "post" && !config.skipAuthRefresh && !config.headers.has("Idempotency-Key")) {
    config.headers.set("Idempotency-Key", newIdempotencyKey());
  }
  return config;
});

let refreshing: Promise<string | null> | null = null;

async function requestNewAccessToken(): Promise<string | null> {
  try {
    const response = await http.post<unknown>("/auth/refresh", undefined, { skipAuthRefresh: true });
    const parsed = envelopeSchema(loginResultSchema).safeParse(response.data);
    const token = parsed.success ? parsed.data.data.accessToken : null;
    setAccessToken(token);
    return token;
  } catch {
    setAccessToken(null);
    return null;
  }
}

/**
 * Single-flight refresh. The browser lock also serialises refreshes across tabs, so a
 * second tab waits and then sends the already-rotated cookie instead of the old one.
 */
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (
    "locks" in navigator
      ? navigator.locks.request("milk-auth-refresh", requestNewAccessToken)
      : requestNewAccessToken()
  ).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

http.interceptors.response.use(undefined, async (error: unknown) => {
  if (!axios.isAxiosError(error) || error.response?.status !== 401 || !error.config) throw toApiError(error);
  const config = error.config;
  if (config.skipAuthRefresh || config.retriedAfterRefresh) throw toApiError(error);
  const token = await refreshAccessToken();
  if (!token) {
    endSession();
    throw toApiError(error);
  }
  config.retriedAfterRefresh = true;
  config.headers.set("Authorization", `Bearer ${token}`);
  return http.request(config);
});

/** GET returning the parsed `data` of the standard envelope. */
export async function apiGet<T extends z.ZodType>(url: string, schema: T, config?: AxiosRequestConfig): Promise<z.output<T>> {
  const response = await http.get<unknown>(url, config);
  return parseEnvelope(schema, response.data);
}

/** GET of a paginated list: rows plus pagination. */
export async function apiList<T extends z.ZodType>(
  url: string,
  item: T,
  params?: Record<string, string | number | boolean | undefined>,
): Promise<{ rows: z.output<T>[]; pagination: Pagination }> {
  const response = await http.get<unknown>(url, { params });
  const envelope = listEnvelope.safeParse(response.data);
  const rows = z.array(item).safeParse(envelope.data?.data);
  if (!envelope.success || !rows.success) throw unexpectedShape();
  return { rows: rows.data, pagination: envelope.data.pagination };
}

/** POST/PUT/PATCH/DELETE returning the parsed `data` of the envelope. */
export async function apiSend<T extends z.ZodType>(
  method: "post" | "put" | "patch" | "delete",
  url: string,
  body: unknown,
  schema: T,
  config?: AxiosRequestConfig,
): Promise<z.output<T>> {
  const response = await http.request<unknown>({ ...config, method, url, data: body });
  return parseEnvelope(schema, response.data);
}

const envelope = z.object({ success: z.literal(true), message: z.string(), data: z.unknown() });
const listEnvelope = envelope.extend({ data: z.array(z.unknown()), pagination: paginationSchema });

function unexpectedShape() {
  return toApiError(new Error("The server sent data in an unexpected shape."));
}

/** Two-step parse: the envelope first, then its data with the endpoint's own schema. */
function parseEnvelope<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const outer = envelope.safeParse(body);
  if (!outer.success) throw unexpectedShape();
  const inner = schema.safeParse(outer.data.data);
  if (!inner.success) throw unexpectedShape();
  return inner.data;
}
