import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const rootDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(rootDir, '..');

export default defineConfig({
    base: '/BIZMIND/',
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            '@': resolve(rootDir, 'src'),
            '@bizmind': resolve(repoRoot, 'resources/js'),
        },
    },
    server: {
        fs: {
            allow: [repoRoot],
        },
    },
    test: {
        environment: 'jsdom',
        setupFiles: './src/test/setup.ts',
        globals: false,
    },
});
