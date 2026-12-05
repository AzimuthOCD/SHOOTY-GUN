import { defineConfig } from 'vite';

// Each build gets an id (the commit on GitHub, a timestamp locally). It's baked
// into the game and also written to version.json, so a running copy can tell
// when a newer one has been published.
const BUILD_ID = process.env.GITHUB_SHA?.slice(0, 7) ?? `dev-${Date.now().toString(36)}`;

export default defineConfig({
  // Relative base so the build works on GitHub Pages under /<repo>/
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: { minify: process.env.NOMIN ? false : 'oxc', chunkSizeWarningLimit: 6000 },
  plugins: [
    {
      name: 'version-json',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) });
      },
    },
  ],
});
