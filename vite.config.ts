import { readdirSync, readFileSync } from 'node:fs';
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
    {
      // The offline copy: a service worker that knows every file in this build.
      name: 'offline',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const files = ['./', ...Object.keys(bundle), ...readdirSync('public')].filter((f) => !/\.(woff|map)$|^version\.json$|^index\.html$/.test(f));
          const source = readFileSync('src/sw.js', 'utf8').replace('__BUILD__', JSON.stringify(BUILD_ID)).replace('__FILES__', JSON.stringify(files));
          this.emitFile({ type: 'asset', fileName: 'sw.js', source });
        },
      },
    },
  ],
});
