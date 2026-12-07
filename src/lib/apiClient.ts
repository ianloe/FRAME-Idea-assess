export class ApiRequestError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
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

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiRequestError(
      'Network error contacting the API. Check your connection or try again.'
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON response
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
}
