// Every block level has at least 20 targets, the game builds what the level file says
// (bar the odd piece the settle drops), and a level stands still until it's shot.
import { startGame, suite } from './harness.mjs';

const MIN = 20;
const SAMPLE = [1, 2, 3, 5, 7, 8, 10, 12, 13, 15, 16, 22, 23, 29, 31, 33, 39, 42, 47, 50, 54, 64, 65, 66, 72, 84, 126, 148, 166, 441, 442, 444, 445, 601];

export default async function run() {
  const t = suite('levels');
  const g = await startGame();
  // From the level file alone: the first 600 levels.
  const small = await g.page.evaluate(([min]) => {
    const out = [];
    for (let n = 1; n <= 600; n++) {
      const d = window.shootyGun.levelDef(n);
      const blocky = d.rows.length || d.structures || (d.platforms ?? []).some((p) => p.rows?.length || p.structures);
      if (blocky && !d.stage && window.shootyGun.countTargets(d) < min) out.push(n);
    }
    return out;
  }, [MIN]);
  t.check(small.length === 0, `every block level in 1 to 600 has ${MIN}+ targets${small.length ? `, short: ${small.join(' ')}` : ''}`);

  for (const n of SAMPLE) {
    await g.call('level', n);
    await g.advance(0.1);
    const built = (await g.state()).blocks.filter((b) => b.kind !== 'weight' && b.kind !== 'steel').length;
    const want = await g.page.evaluate((n) => window.shootyGun.countTargets(window.shootyGun.levelDef(n)), n);
    await g.advance(5);
    const after = (await g.state()).blocks.filter((b) => b.kind !== 'weight' && b.kind !== 'steel').length;
    // The hidden settle may drop the odd piece that wouldn't stay put; never many.
    t.check(built >= Math.max(MIN, want * 0.93) && after === built, `level ${n}: ${built} built of ${want}, ${after} still standing after 5 s`);
    // Never shooting up at a rock: the muzzle stands above every rock top.
    const h = await g.call('heights');
    t.check(h.muzzle > h.top + 0.5, `level ${n}: muzzle ${h.muzzle.toFixed(2)} m over the highest rock top ${h.top.toFixed(2)} m`);
  }
  // Everything fits an upright phone without scrolling: no layout wider than this.
  const wide = await g.page.evaluate(() => {
    const out = [];
    for (let n = 1; n <= 120; n++) {
      window.shootyGun.level(n);
      const f = window.shootyGun.framingInfo();
      if (f && f.w > 8.6) out.push(`${n} (${f.w} m)`);
    }
    return out;
  });
  t.check(wide.length === 0, `levels 1 to 120 are all 8.6 m wide or less${wide.length ? `, too wide: ${wide.join(' ')}` : ''}`);
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();

  // Every target is in plain sight: far steel isn't behind a tree or mesa or past the edge
  // of the screen, and nothing sits under the booster buttons. Upright phone and iPad.
  for (const device of ['iPhone 13', 'iPad Pro 11 landscape']) {
    const p = await startGame({ device });
    const bad = await p.page.evaluate(() => {
      const out = [];
      for (const n of [3, 8, 13, 39, 46, 55, 120, 127, 199, 343, 415, 448]) {
        const g = window.shootyGun;
        g.level(n);
        g.advance(3);
        const c = document.querySelector('canvas').getBoundingClientRect();
        const rects = [...document.querySelectorAll('#boosters .booster')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
        for (const s of g.sightLines()) {
          const x0 = c.left + ((s.box[0] + 1) / 2) * c.width;
          const x1 = c.left + ((s.box[2] + 1) / 2) * c.width;
          const y0 = c.top + ((1 - s.box[3]) / 2) * c.height;
          const y1 = c.top + ((1 - s.box[1]) / 2) * c.height;
          if (rects.some((r) => x1 > r.left && x0 < r.right && y1 > r.top && y0 < r.bottom)) out.push(`${n} ${s.kind} under the buttons`);
          if (Math.abs(s.ndc[0]) > 0.95 || Math.abs(s.ndc[1]) > 0.95) out.push(`${n} ${s.kind} off screen`);
          if (s.far && s.hidden) out.push(`${n} far steel behind ${s.hidden}`);
        }
      }
      return out;
    });
    t.check(bad.length === 0, `${device}: every target in sight${bad.length ? `: ${bad.slice(0, 4).join('; ')}` : ''}`);
    await p.close();
  }
  return t.done();
}
