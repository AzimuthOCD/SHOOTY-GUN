// Plays each weak-point puzzle: the known opening shot, then a plain cleanup. Each must
// be won with the ammo the puzzle gives.
// Slow: run with `npm run test:puzzles` after changing puzzles or block physics.
import { startGame, suite } from './harness.mjs';

const k = (kind, i = 0, extra = {}) => ({ kind, i, ...extra });
// Level numbers are 1-based, as in shootyGun.level().
const PUZZLES = [
  { name: 'DOMINOES', level: 6, shots: [] },
  { name: 'POWDER KEG', level: 9, shots: [k('glass', 0, { sort: 'y', wait: 3 }), k('tnt', 0, { wait: 3 })] },
  { name: 'HEAVY TOP', level: 13, shots: [k('glass'), k('glass'), k('glass')] },
  { name: 'TNT CORE', level: 17, shots: [k('tnt', 0, { wait: 3 })] },
  { name: 'DEAD WEIGHT', level: 21, shots: [k('glass'), k('glass')] },
  { name: 'SLICK SHELF', level: 25, shots: [k('glass', 0, { sort: 'y' }), k('glass', 0, { sort: 'y', wait: 3 })] },
  { name: 'TIMBER', level: 30, shots: [k('glass', 0, { sort: 'y' }), k('glass', 0, { sort: 'y' }), k('glass', 0, { sort: 'y' }), k('glass', 0, { sort: 'y', wait: 3 })] },
  { name: 'LOG ROLL', level: 34, shots: [k('glass', 0, { sort: 'y' }), k('glass', 1, { sort: 'y', wait: 3 })] },
  { name: 'LOAD BEARING', level: 40, shots: [k('glass', 0, { sort: 'y', wait: 3 })] },
  { name: 'COUNTING HOUSE', level: 45, shots: [k('glass', 0, { sort: 'y', wait: 3 }), k('glass', 0, { sort: 'y', wait: 3 })] },
];

export default async function run() {
  const t = suite('puzzles');
  const g = await startGame();
  await g.call('killCam', false);
  await g.call('coins', 0);
  for (const pz of PUZZLES) {
    await g.call('level', pz.level);
    await g.advance(2.5);
    for (const sh of pz.shots) {
      const s = await g.state();
      if (s.phase !== 'playing' || s.ammo <= 0) break;
      const list = s.blocks.filter((q) => q.kind === sh.kind).sort((a, b) => (sh.sort === 'y' ? a.y - b.y : a.x - b.x) || b.z - a.z);
      const q = list[sh.i];
      if (!q) continue;
      await g.call('shootAt', q.x + (sh.dx ?? 0), q.y + (sh.dy ?? 0), q.z + 0.45);
      await g.advance(sh.wait ?? 2.2);
    }
    // Then clean up what's left, lowest first, with the rounds still in hand.
    for (let i = 0; i < 30; i++) {
      const s = await g.state();
      if (s.phase !== 'playing' || s.ammo <= 0) break;
      const ts = s.blocks.filter((q) => q.kind !== 'weight').sort((a, b) => a.y - b.y || b.z - a.z);
      if (!ts.length) {
        await g.advance(1);
        continue;
      }
      await g.call('shootAt', ts[0].x, ts[0].y, ts[0].z + 0.45);
      await g.advance(2.4);
    }
    await g.advance(3);
    const s = await g.state();
    t.check(s.phase === 'won', `${pz.name}: ${s.phase}, ${s.blocks.filter((q) => q.kind !== 'weight').length} left`);
  }
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
