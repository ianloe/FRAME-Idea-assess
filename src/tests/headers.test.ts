import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('Security headers, Service Worker & plain-text error rendering', () => {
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

  it('hardens public/sw.js against cache.addAll and Access login HTML caching', () => {
    const sw = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).not.toContain('cache.addAll');
    expect(sw).toContain('isAccessLoginResponse');
    expect(sw).toContain('cloudflareaccess.com');
    expect(sw).toContain("if (url.search !== '') return;");
    expect(sw).toContain('!isHtmlResponse(response)');
  });

  it('replaces __SW_BUILD_VERSION__ in built dist/sw.js when dist exists', () => {
    const distSw = resolve(process.cwd(), 'dist/sw.js');
    if (existsSync(distSw)) {
      const built = readFileSync(distSw, 'utf8');
      expect(built).not.toContain('__SW_BUILD_VERSION__');
    }
  });

  it('never uses dangerouslySetInnerHTML in src/', () => {
    const files = collectTsFiles(resolve(process.cwd(), 'src'));
    for (const file of files) {
      if (file.includes('/tests/')) continue;
      const content = readFileSync(file, 'utf8');
      expect(content).not.toContain('dangerouslySetInnerHTML');
    }
  });
});
