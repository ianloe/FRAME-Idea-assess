import { z } from 'zod';

export const MAX_BODY_BYTES = 100 * 1024; // 100 KB

export class PayloadTooLargeError extends Error {
  constructor() {
    super('Payload too large. Maximum request size is 100 KB.');
    this.name = 'PayloadTooLargeError';
  }
}

/**
 * Reads request.body incrementally via getReader() and aborts immediately
 * as soon as cumulative byte length exceeds maxBytes (handles chunked encoding).
 */
export async function readBodyWithLimit(
  request: Request,
  maxBytes: number = MAX_BODY_BYTES
): Promise<string> {
  if (!request.body) {
    return '';
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore stream cancel errors on abort
        }
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder().decode(combined);
}

export async function parseRequestBody<T extends z.ZodTypeAny>(
  request: Request,
  schema: T
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: Response }> {
  if (request.method !== 'POST') {
    return {
      ok: false,
      response: Response.json({ error: 'Method not allowed. Use POST.' }, { status: 405 }),
    };
  }

  let rawText: string;
  try {
    rawText = await readBodyWithLimit(request, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return {
        ok: false,
        response: Response.json({ error: err.message }, { status: 413 }),
      };
    }
    return {
      ok: false,
      response: Response.json({ error: 'Unable to read request body.' }, { status: 400 }),
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      response: Response.json({ error: 'Request body must be valid JSON.' }, { status: 400 }),
    };
  }

  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    const issue = validated.error.issues[0];
    return {
      ok: false,
      response: Response.json(
        {
          error: `Invalid request payload at "${issue?.path.join('.') || 'root'}": ${issue?.message ?? 'Validation error'}`,
        },
        { status: 400 }
      ),
    };
  }

  return { ok: true, data: validated.data };
}
