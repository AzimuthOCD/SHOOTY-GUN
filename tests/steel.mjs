// Steel that's hit falls and is cleared, and only what's hit.
import { startGame, suite } from './harness.mjs';

export default async function run() {
  const t = suite('steel');
  const g = await startGame();
  await g.call('custom', {
    stage: 'T', ammo: 30, depth: 1, rows: [],
    platforms: [
      { x: -3, w: 3.8, d: 1.4, steel: [{ type: 'rack', x: 0 }] },
      { x: 3, w: 3, d: 1.6, steel: [{ type: 'tree', x: 0 }] },
    ],
  });
  await g.advance(0.5);
  let s = await g.state();
  const total = s.steel.length;
  const targets = s.steel.filter((_, i) => i % 2 === 0);
  for (const st of targets) {
    await g.call('shootAt', st.x, st.y, st.z);
    await g.advance(0.7);
  }
  await g.advance(2);
  s = await g.state();
  t.check(s.steel.length === total - targets.length, `${targets.length} of ${total} shot, ${s.steel.length} left standing`);
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
