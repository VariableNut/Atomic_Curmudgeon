import { ApiError } from "./errors.ts";

export type FetchLike = typeof fetch;

export type JsonRequest = {
  method?: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
};

export type DryRunRequest = {
  dryRun: true;
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
};

export function isDryRun(value: unknown): value is DryRunRequest {
  return Boolean(value && typeof value === "object" && (value as DryRunRequest).dryRun === true);
}

function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const redacted: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    redacted[key] = /authorization/i.test(key) ? "Bearer <redacted>" : value;
  }
  return redacted;
}

export function describeDryRun(request: DryRunRequest): DryRunRequest {
  return {
    ...request,
    headers: redactHeaders(request.headers),
  };
}

export async function requestJson<T>(
  req: JsonRequest,
  options: { fetch?: FetchLike; dryRun?: boolean; signal?: AbortSignal } = {},
): Promise<T | DryRunRequest> {
  const method = (req.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { ...req.headers };
  let body: string | undefined;

  if (req.body !== undefined) {
    headers["content-type"] ??= "application/json";
    body = JSON.stringify(req.body);
  }

  if (options.dryRun) {
    return {
      dryRun: true,
      method,
      url: req.url,
      headers,
      body: req.body,
    };
  }

  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = req.timeoutMs ?? 60_000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
  }

  let response: Response;
  try {
    response = await fetchImpl(req.url, {
      method,
      headers,
      body,
      signal: controller.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (controller.signal.aborted && message.toLowerCase().includes("abort")) {
      throw new ApiError(`Request timed out after ${timeoutMs}ms: ${req.url}`);
    }
    throw new ApiError(`Network error calling ${method} ${req.url}: ${message}`);
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  const payload = text ? parseBody(text) : undefined;

  if (!response.ok) {
    throw new ApiError(
      formatApiError(method, req.url, response.status, payload, text),
      response.status,
    );
  }

  return payload as T;
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function formatApiError(
  method: string,
  url: string,
  status: number,
  payload: unknown,
  text: string,
): string {
  const detail = extractErrorMessage(payload) ?? text.slice(0, 500) ?? "(empty body)";
  return `${method} ${url} failed with HTTP ${status}: ${detail}`;
}

function extractErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return typeof payload === "string" ? payload : undefined;
  }

  const record = payload as Record<string, unknown>;
  if (typeof record.message === "string") {
    return record.message;
  }
  if (typeof record.error === "string") {
    return record.error;
  }
  if (record.error && typeof record.error === "object") {
    const nested = record.error as Record<string, unknown>;
    if (typeof nested.message === "string") {
      return nested.message;
    }
  }
  return undefined;
}
