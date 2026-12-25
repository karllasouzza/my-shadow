import { aiDebug, aiWarn } from "../../log";
import { fail, ok, type Result } from "@/shared/utils/app-error";
import type { FetchedPage, FetchUrlOptions } from "../types";
import { decodePage, isLegacyPage } from "../utils/charset";
import { isValidFetchUrl } from "../utils/url-validator";

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
  "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.5",
  Connection: "keep-alive",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Cache-Control": "max-age=0",
  DNT: "1",
};

const USER_AGENT_POOL: readonly string[] = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
];

export async function fetchUrl(
  url: string,
  options?: FetchUrlOptions,
): Promise<Result<FetchedPage>> {
  const validation = validateRequest(url);
  if (validation) return validation;

  const {
    timeoutMs = 15_000,
    maxSizeBytes = 5 * 1024 * 1024,
    retryAttempts = 2,
    headers: customHeaders,
    signal,
    isArticle = false,
  } = options ?? {};

  let lastError: Error | undefined;
  for (let attempt = 0; attempt <= retryAttempts; attempt++) {
    try {
      const response = await attemptFetch(
        url,
        buildHeaders(customHeaders),
        signal,
        timeoutMs,
      );
      return await processResponse(response, url, maxSizeBytes, isArticle);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (!isTransientError(lastError) || attempt >= retryAttempts) break;
      const delay = getRetryDelay(attempt, 500);
      aiWarn(
        "FETCH:retry",
        `attempt=${attempt + 1} delay=${delay}ms url=${url}`,
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  return buildFetchError(url, lastError);
}

function validateRequest(url: string): Result<never> | null {
  if (!isValidFetchUrl(url)) {
    return fail("BLOCKED", "URL validation failed: blocked or invalid URL");
  }
  return null;
}

function buildHeaders(
  customHeaders?: Record<string, string>,
): Record<string, string> {
  const headers = { ...BROWSER_HEADERS, "User-Agent": getRandomUserAgent() };
  if (customHeaders) Object.assign(headers, customHeaders);
  return headers;
}

async function attemptFetch(
  url: string,
  headers: Record<string, string>,
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const combinedSignal = combineSignals(controller.signal, signal);

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  aiDebug("FETCH:attempt", `url=${url} timeout=${timeoutMs}ms`);

  try {
    const response = await fetch(url, {
      headers,
      signal: combinedSignal,
      redirect: "follow",
    } as RequestInit);
    clearTimeout(timer);
    return response;
  } catch (error) {
    clearTimeout(timer);
    if (controller.signal.aborted && !signal?.aborted) {
      const err = new Error(`Request timed out after ${timeoutMs}ms.`);
      (err as unknown as Record<string, unknown>)["isTimeout"] = true;
      throw err;
    }
    throw error;
  }
}

async function processResponse(
  response: Response,
  url: string,
  maxSizeBytes: number,
  isArticle: boolean,
): Promise<Result<FetchedPage>> {
  // A public address can lead to one inside the network of the person.
  if (response.url && !isValidFetchUrl(response.url)) {
    return fail("BLOCKED", "Redirected to a blocked URL");
  }
  if (Number(response.headers.get("content-length")) > maxSizeBytes) {
    return fail("SIZE_LIMIT", `Response is over ${maxSizeBytes} bytes`);
  }
  const html = await readStreamedBody(response, maxSizeBytes);
  if (html === null) {
    return fail(
      "SIZE_LIMIT",
      `Response exceeded size limit of ${maxSizeBytes} bytes`,
    );
  }

  if (!response.ok) {
    return handleNonOkResponse(response, url, html);
  }

  // DuckDuckGo answers 202 when it asks for proof that this is not a robot.
  if (!isArticle && (response.status === 202 || detectBlocking(html))) {
    return fail(
      "CAPTCHA",
      "Request was blocked by the server (CAPTCHA detected).",
    );
  }

  return ok({
    html,
    url,
    statusCode: response.status,
    contentType: response.headers.get("content-type") ?? "",
  });
}

function handleNonOkResponse(
  response: Response,
  _url: string,
  html: string,
): Result<never> {
  if (
    (response.status === 403 || response.status === 429) &&
    detectBlocking(html)
  ) {
    const msg =
      response.status === 429
        ? "Rate limited. Please try again later."
        : "Request was blocked.";
    return fail("CAPTCHA", msg);
  }
  return fail(
    "NETWORK_ERROR",
    `HTTP ${response.status}: ${response.statusText}`,
  );
}

async function readStreamedBody(
  response: Response,
  maxSize: number,
): Promise<string | null> {
  const contentType = response.headers.get("content-type") ?? "";
  // React Native has no stream, and reads UTF-8 much faster than JavaScript.
  if (!response.body?.getReader) {
    const copy = response.clone();
    const text = await response.text();
    if (text.length > maxSize) return null;
    return isLegacyPage(contentType, text)
      ? decodePage(new Uint8Array(await copy.arrayBuffer()), contentType)
      : text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxSize) {
      reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(totalBytes);
  let position = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, position);
    position += chunk.byteLength;
  }
  return decodePage(bytes, contentType);
}

function detectBlocking(body: string): boolean {
  const patterns = [
    /captcha/i,
    /unusual.?traffic/i,
    /automated.?access/i,
    /too many requests/i,
    /please verify/i,
    /anomaly[-.](?:modal|js)/i,
  ];
  return patterns.some((p) => p.test(body));
}

function getRandomUserAgent(): string {
  return USER_AGENT_POOL[Math.floor(Math.random() * USER_AGENT_POOL.length)];
}

function isTransientError(error: Error): boolean {
  const msg = error.message;
  return (
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("socket hang up") ||
    msg.includes("network error")
  );
}

function getRetryDelay(attempt: number, baseMs: number): number {
  const exponential = baseMs * Math.pow(2, attempt);
  const jitter = Math.random() * exponential * 0.3;
  return Math.floor(exponential + jitter);
}

function buildFetchError(
  _url: string,
  error: Error | undefined,
): Result<never> {
  if (!error) {
    return fail("NETWORK_ERROR", "Request failed after retries");
  }
  const isTimeout =
    (error as unknown as Record<string, unknown>)["isTimeout"] === true ||
    error.message.includes("timed out");
  const code = isTimeout ? "TIMEOUT" : "NETWORK_ERROR";
  return fail(code, error.message);
}

function combineSignals(
  ...signals: (AbortSignal | undefined)[]
): AbortSignal | undefined {
  const valid = signals.filter((s): s is AbortSignal => s != null);
  if (valid.length === 0) return undefined;
  const controller = new AbortController();
  for (const sig of valid) {
    if (sig.aborted) {
      controller.abort(sig.reason);
      return controller.signal;
    }
    sig.addEventListener("abort", () => controller.abort(sig.reason), {
      once: true,
    });
  }
  return controller.signal;
}
