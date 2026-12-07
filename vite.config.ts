import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function swVersionPlugin() {
  return {
    name: 'sw-version-stamp',
    closeBundle() {
      const swPath = resolve(process.cwd(), 'dist/sw.js');
      if (existsSync(swPath)) {
        const content = readFileSync(swPath, 'utf8').replace(
          '__SW_BUILD_VERSION__',
          `v2-${Date.now().toString(36)}`
        );
        writeFileSync(swPath, content, 'utf8');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), swVersionPlugin()],
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
  },
});
