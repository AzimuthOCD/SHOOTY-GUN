// Shared test setup: serves the built game with Vite's preview server, opens it in
// headless Chromium and stops the real-time clock so every test steps the game itself
// (window.shootyGun.advance). Results then don't depend on how fast the machine is.
import { preview } from 'vite';
import { chromium, devices } from 'playwright';

export async function startGame({ device = 'iPad Pro 11 landscape', save, context } = {}) {
  const server = await preview({ preview: { port: 0, strictPort: false }, logLevel: 'silent' });
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const { defaultBrowserType, ...dev } = devices[device] ?? {};
  const { standalone, ...opts } = context ?? {};
  const ctx = await browser.newContext({ ...dev, deviceScaleFactor: 1, ...opts });
  // Run as if opened from the home screen, where iOS reports a window shorter than the screen.
  if (standalone) await ctx.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  if (save) await ctx.addInitScript((s) => localStorage.setItem('shooty-gun-save-v1', JSON.stringify(s)), save);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.shootyGun && document.getElementById('title-screen'));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.shootyGun.manual(true));
  const g = {
    page,
    errors,
    call: (name, ...args) => page.evaluate(([n, a]) => window.shootyGun[n](...a), [name, args]),
    advance: (s) => page.evaluate((t) => window.shootyGun.advance(t), s),
    state: () => page.evaluate(() => window.shootyGun.state()),
    async close() {
      await browser.close();
      await new Promise((r) => server.httpServer.close(r));
    },
  };
  return g;
}

/** Tiny test runner: named checks, a summary, and a failing exit code if anything broke. */
export function suite(name) {
  const fails = [];
  let count = 0;
  return {
    check(ok, label) {
      count++;
      if (!ok) fails.push(label);
      console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}`);
    },
    done() {
      console.log(`${name}: ${count - fails.length}/${count} passed`);
      return fails.length === 0;
    },
  };
}
