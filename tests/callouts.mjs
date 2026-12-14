// WEAK POINT! and chain callouts, the slow-mo kill cam, ONE SHOT CLEAR! and quick restart.
import { startGame, suite } from './harness.mjs';

const SHOTS = process.env.SHOTS_DIR; // set to save screenshots of the kill cam

export default async function run() {
  const t = suite('callouts');
  const g = await startGame();
  const { page } = g;
  const text = (id) => page.textContent(id);

  // A load on a lintel: knock out a pillar and everything on it comes down.
  const LINTEL = { name: 'LINTEL', ammo: 5, depth: 1, rows: ['CCSCC', 'CSCSC', 'CCSCC', 'CSCSC', '#####', '|...|', '|...|', 'P...P'] };
  await g.call('custom', LINTEL);
  await g.advance(2.5);
  const pillar = (await g.state()).blocks.filter((b) => b.kind === 'pillar').sort((a, b) => a.x - b.x)[0];
  await g.call('shootAt', pillar.x, pillar.y - 1, pillar.z + 0.45);
  let sawKill = false;
  for (let i = 0; i < 40 && !sawKill; i++) {
    await g.advance(0.1);
    sawKill = (await g.call('killCam')) > 0;
  }
  const s = await g.call('lastShot');
  t.check(s.above >= 2, `pillar had ${s.above} targets resting on it`);
  t.check(s.weak, 'called a WEAK POINT');
  t.check(sawKill, 'kill cam started');
  t.check((await text('#callout-main')) === 'WEAK POINT!', 'callout reads WEAK POINT!');
  if (SHOTS) {
    await g.advance(0.6);
    await page.screenshot({ path: `${SHOTS}/killcam.png` });
  }
  const before = await g.call('time');
  await g.advance(1);
  const slow = (await g.call('time')) - before;
  t.check(slow < 0.5, `game runs slow during the kill cam (${slow.toFixed(2)} s in 1 s)`);
  await g.advance(3);
  t.check((await g.call('killCam')) <= 0, 'kill cam ends on its own');

  // Tapping skips it.
  await g.call('custom', LINTEL);
  await g.advance(2.5);
  const full = (await g.state()).ammo;
  await g.call('shootAt', pillar.x, pillar.y - 1, pillar.z + 0.45);
  for (let i = 0; i < 40 && !((await g.call('killCam')) > 0); i++) await g.advance(0.1);
  await page.mouse.click(500, 400);
  t.check((await g.call('killCam')) <= 0, 'a tap skips the kill cam');
  t.check((await g.state()).ammo === full - 1, 'the skip tap does not fire');

  // Quick restart puts the level back as it started.
  await page.click('#hud-restart-btn');
  await g.advance(0.5);
  const r = await g.state();
  t.check(r.phase === 'playing' && r.ammo === full, `restart refills ammo (${r.ammo}) and keeps playing`);

  // One crate, one round: ONE SHOT CLEAR!
  await g.call('custom', { name: 'TEST', ammo: 3, depth: 1, rows: ['C'] });
  await g.advance(1);
  const b = (await g.state()).blocks[0];
  const coins = (await g.state()).coins;
  await g.call('shootAt', b.x, b.y, b.z + 0.45);
  for (let i = 0; i < 30 && (await text('#callout-main')) !== 'ONE SHOT CLEAR!'; i++) await g.advance(0.1);
  t.check((await text('#callout-main')) === 'ONE SHOT CLEAR!', 'ONE SHOT CLEAR! on a one-shot win');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/oneshot.png` });
  t.check((await g.state()).coins - coins >= 11, 'paid the 10 coin bonus');

  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
