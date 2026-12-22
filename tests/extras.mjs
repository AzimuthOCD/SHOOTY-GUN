// The shop, boosters that ask before spending, music, and playing with no internet.
import { startGame, suite } from './harness.mjs';

export default async function run() {
  const t = suite('extras');
  const g = await startGame({ save: { level: 2, coins: 150, stars: [3, 3], boosters: { triple: 0, mega: 2, bomb: 2, rapid: 2 } } });
  const { page } = g;
  const save = () => g.call('save');

  await page.click('#shop-btn');
  const item = (id) => page.click(`[data-item="${id}"]`);
  await item('ball-golden');
  t.check((await save()).coins === 150, "can't buy what you can't afford");
  await item('ball-slime');
  t.check((await save()).coins === 150, 'one tap only asks');
  await item('ball-slime');
  let s = await save();
  t.check(s.coins === 50 && s.skins.ball === 'slime' && s.owned.includes('ball-slime'), 'second tap buys it and puts it on');
  await item('ball-iron');
  await item('ball-slime');
  s = await save();
  t.check(s.coins === 50 && s.skins.ball === 'slime', 'switching back to something you own is free');
  await page.click('#shop-back');

  await page.click('#play-btn', { force: true }); // it never stops pulsing
  await g.advance(0.3);
  const [asked, sold] = await page.evaluate(() => {
    const btn = document.querySelector('[data-booster="triple"]');
    btn.click();
    const first = window.shootyGun.save();
    btn.click();
    return [first, window.shootyGun.save()];
  });
  t.check(asked.coins === 50 && asked.boosters.triple === 0, 'an empty booster asks first');
  t.check(sold.coins === 10 && sold.boosters.triple === 1, 'and sells on the second tap');

  await page.waitForTimeout(1500);
  let m = await g.call('musicInfo');
  t.check(m.off === 0, "every song's melody fits its chords");
  t.check(m.played > 0 && m.theme === 'desert', `music plays (${m.played} notes so far)`);
  await page.click('#pause-btn');
  await page.click('#music-btn');
  m = await g.call('musicInfo');
  t.check(!m.on && !(await save()).music && (await save()).sound, 'music switches off on its own');

  // Pull the plug, then open the game again.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.shootyGun && document.fonts.check('20px "Lilita One"'));
  await page.click('#play-btn', { force: true }); // it never stops pulsing
  t.check((await g.state()).phase === 'playing', 'opens and plays with no internet');
  t.check((await save()).skins !== undefined, 'with a save');
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
