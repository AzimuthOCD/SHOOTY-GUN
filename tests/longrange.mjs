// Through the scope with the BDC holdover, the long-range steel is hit from 100 to 600 yards,
// and nothing on the rocks blocks the line of sight to any long-range target.
import { startGame, suite } from './harness.mjs';

const LONG_LEVEL = 53;

export default async function run() {
  const t = suite('longrange');
  const g = await startGame();
  await g.call('level', LONG_LEVEL);
  await g.advance(0.8);
  await g.call('setWind', 0);
  await g.call('scope', true, 24);
  await g.advance(0.5);
  const far = (await g.state()).steel.filter((s) => s.far);
  t.check(far.length > 0, `level ${LONG_LEVEL} has long-range steel`);
  for (const st of far) {
    const yd = Math.hypot(st.x, st.z - 3.3) / 0.9144;
    const hold = Math.round(yd / 100) * 100;
    await g.call('scopeHold', st.x, st.y, st.z, hold);
    await g.advance(0.3);
    const find = (s) => s.steel.find((q) => Math.abs(q.x - st.x) < 0.01 && Math.abs(q.z - st.z) < 0.01);
    const before = find(await g.state());
    await g.call('scopeFire');
    await g.advance(2.5);
    const after = find(await g.state());
    const hit = !after || after.hits > before.hits || Math.abs(after.spin ?? 0) > 0.05;
    t.check(hit, `${Math.round(yd / 50) * 50} yd with ${hold} yd hold`);
  }
  await g.call('scope', false);

  // Line of sight on every level with long-range steel.
  for (let n = 1; n <= 70; n++) {
    await g.call('level', n);
    await g.advance(0.5);
    const los = await g.call('losCheck');
    for (const q of los) t.check(q.ok, `level ${n}: ${q.yd} yd target at x ${q.x} in clear view${q.ok ? '' : `, blocked at ${q.blockedAt}`}`);
  }
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();

  // From the iPhone home screen the game view runs taller than the window: the crosshair
  // must still sit on the middle of the view, where the scope looks.
  const h = await startGame({ device: null, context: { viewport: { width: 390, height: 800 }, screen: { width: 390, height: 844 }, hasTouch: true, isMobile: true, standalone: true } });
  await h.call('level', LONG_LEVEL);
  await h.advance(0.8);
  await h.call('scope', true, 12);
  await h.advance(0.5);
  const off = await h.page.evaluate(() => {
    const c = document.querySelector('canvas').getBoundingClientRect();
    const r = document.querySelector('#scope .scope-reticle').getBoundingClientRect();
    return [r.left + r.width / 2 - (c.left + c.width / 2), r.top + r.height / 2 - (c.top + c.height / 2)];
  });
  t.check(Math.abs(off[0]) < 1 && Math.abs(off[1]) < 1, `home screen iPhone: crosshair on the middle of the view (off by ${off.map((n) => n.toFixed(1)).join(', ')} px)`);
  await h.close();
  return t.done();
}
