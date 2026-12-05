import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages under /<repo>/
export default defineConfig({ base: './', build: { minify: process.env.NOMIN ? false : 'oxc', chunkSizeWarningLimit: 6000 } });
