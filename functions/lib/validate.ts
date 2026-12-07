import { z } from 'zod';

const MAX_BODY_BYTES = 100 * 1024; // 100 KB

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
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: Response.json({ error: 'Unable to read request body.' }, { status: 400 }),
    };
  }

  if (new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: Response.json(
        { error: 'Payload too large. Maximum request size is 100 KB.' },
        { status: 413 }
      ),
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
