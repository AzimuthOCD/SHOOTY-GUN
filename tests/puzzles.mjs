// Plays each weak-point puzzle with a known line of shots. A puzzle passes if it's won,
// or what's left standing (not counting weights) is no more than the rounds still in hand.
// Slow: run with `npm run test:puzzles` after changing puzzles or block physics.
import { startGame, suite } from './harness.mjs';

const k = (kind, i = 0, extra = {}) => ({ kind, i, ...extra });
// Level numbers are 1-based, as in shootyGun.level().
const PUZZLES = [
  { name: 'LINTEL', level: 6, shots: [k('pillar', 0, { dy: -1, wait: 3.5 }), k('stone')] },
  { name: 'POWDER KEG', level: 9, shots: [k('glass', 0, { sort: 'y', wait: 3.5 }), k('stone')] },
  { name: 'HEAVY TOP', level: 13, shots: [k('glass'), k('glass'), k('glass')] },
  { name: 'TNT CORE', level: 17, shots: [k('tnt', 0, { wait: 3.5 }), k('stone'), k('pillar')] },
  { name: 'DEAD WEIGHT', level: 21, shots: [k('glass'), k('glass')] },
  { name: 'ICE SHELF', level: 25, shots: [k('glass', 0, { sort: 'y' }), k('glass', 0, { sort: 'y', wait: 3.5 }), k('beam'), k('ice')] },
  { name: 'BALANCE', level: 30, shots: [k('stone', 0, { wait: 3.5 }), k('beam'), k('pillar')] },
  { name: 'LOG ROLL', level: 34, shots: [k('glass', 0, { sort: 'y' }), k('glass', 1, { sort: 'y', wait: 3.5 }), k('glass'), k('beam')] },
  { name: 'LOAD BEARING', level: 40, shots: [k('glass', 0, { sort: 'y', wait: 3.5 }), k('beam'), k('stone'), k('ice')] },
  { name: 'COUNTING HOUSE', level: 45, shots: [k('glass', 0, { sort: 'y', wait: 3.5 }), k('glass', 0, { wait: 3.5 }), k('beam'), k('stone'), k('ice'), k('stone')] },
];

export default async function run() {
  const t = suite('puzzles');
  const g = await startGame();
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
    await g.advance(4.5);
    const s = await g.state();
    const left = s.blocks.filter((q) => q.kind !== 'weight').length;
    t.check(s.phase === 'won' || left <= s.ammo, `${pz.name}: ${s.phase}, ${left} left, ${s.ammo} rounds in hand`);
  }
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
