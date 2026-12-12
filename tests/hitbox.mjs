// The IPSC silhouette counts hits only on the steel: near, at 300 and at 600 yards.
import { startGame, suite } from './harness.mjs';

// [label, dx, dy (IPSC units from the bottom middle), should hit]
const SHOTS = [
  ['center', 0, 0.6, true],
  ['head', 0, 1.2, true],
  ['beside head', 0.34, 1.25, false],
  ['4 cm past side', 0.49, 0.4, false],
  ['3 cm inside edge', 0.42, 0.4, true],
  ['above head', 0, 1.4, false],
  ['shoulder corner', 0.43, 0.95, false],
];
const RANGES = [
  { x: 0, w: 2.4, d: 1.6, steel: [{ type: 'ipsc', x: 0, hits: 99 }] },
  { yards: 300, x: 0, w: 4, d: 3, steel: [{ type: 'ipsc', x: 0, hits: 99 }] },
  { yards: 600, x: 0, w: 4, d: 3, steel: [{ type: 'ipsc', x: 0, hits: 99 }] },
];

export default async function run() {
  const t = suite('hitbox');
  const g = await startGame();
  for (const plat of RANGES) {
    for (const [label, dx, dy, want] of SHOTS) {
      await g.call('custom', { stage: 'T', ammo: 9, depth: 1, rows: [], platforms: [plat] });
      await g.advance(0.3);
      await g.call('setWind', 0);
      const s = (await g.state()).steel[0];
      await g.call('shootAt', s.x + dx * s.sc, s.by + dy * s.sc, s.z);
      await g.advance(plat.yards ? 2.5 : 0.8);
      const hit = (await g.state()).steel[0].hits > 0;
      t.check(hit === want, `${plat.yards ? plat.yards + ' yd' : 'near'} ${label}: ${hit ? 'hit' : 'miss'}`);
    }
  }
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
