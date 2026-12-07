const DEFAULT_TIMEOUT_MS = 60_000;

export class ApiRequestError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

export class SessionExpiredError extends Error {
  status: number;
  constructor(
    message = 'Your session has expired. Your work is kept in this tab. Please sign in again.',
    status = 401
  ) {
    super(message);
    this.name = 'SessionExpiredError';
    this.status = status;
  }
}

export function isJsonMediaType(header: string | null): boolean {
  if (!header) return false;
  const mediaType = header.split(';')[0]?.trim().toLowerCase() ?? '';
  return mediaType === 'application/json' || mediaType.endsWith('+json');
}

export async function postJson<TResponse, TBody = unknown>(
  url: string,
  body: TBody,
  signal?: AbortSignal
): Promise<TResponse> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new ApiRequestError(
      'You appear to be offline. Reconnect to run AI analysis (your local edits are safe).'
    );
  }

  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), DEFAULT_TIMEOUT_MS);

  const onCallerAbort = () => timeoutController.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'manual',
        signal: timeoutController.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (signal?.aborted) {
          throw err;
        }
        throw new ApiRequestError('Request timed out after 60 seconds. Please try again.', 504);
      }
      throw new ApiRequestError(
        'Network error contacting the API. Check your connection or try again.'
      );
    }

    if (
      response.type === 'opaqueredirect' ||
      response.redirected ||
      response.status === 401 ||
      response.status === 403
    ) {
      throw new SessionExpiredError(undefined, response.status || 401);
    }

    if (!isJsonMediaType(response.headers.get('Content-Type'))) {
      if (response.ok) {
        throw new SessionExpiredError(undefined, 401);
      }
      throw new ApiRequestError(
        `Unexpected non-JSON response (HTTP ${response.status}).`,
        response.status
      );
    }

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (signal?.aborted) throw err;
        throw new ApiRequestError('Request timed out while reading response.', 504);
      }
      throw new ApiRequestError(`Invalid JSON response (HTTP ${response.status}).`, response.status);
    }

    if (!response.ok) {
      const serverMsg =
        typeof payload === 'object' &&
        payload !== null &&
        'error' in payload &&
        typeof (payload as { error: unknown }).error === 'string'
          ? (payload as { error: string }).error
          : `Request failed (HTTP ${response.status}).`;
      throw new ApiRequestError(serverMsg, response.status);
    }

    return payload as TResponse;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}
