import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Cloudflare Pages public/_headers', () => {
  it('defines live security headers on /* without being commented out', () => {
    const content = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf8');
    expect(content).not.toContain('*/');
    expect(content).toMatch(/^\/\*\s*$/m);
    expect(content).toContain('Content-Security-Policy:');
    expect(content).toContain('upgrade-insecure-requests');
    expect(content).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    expect(content).toContain('X-Content-Type-Options: nosniff');
    expect(content).toContain('X-Frame-Options: DENY');
    expect(content).toContain('Referrer-Policy: no-referrer');
    expect(content).toContain('Cross-Origin-Opener-Policy: same-origin');
    expect(content).toContain('Cross-Origin-Resource-Policy: same-origin');
    expect(content).toContain('/sw.js');
    expect(content).toContain('/index.html');
    expect(content).toContain('/assets/*');
  });
});
