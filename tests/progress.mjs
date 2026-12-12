// Saved stars, the replay coin rule, the level map and the paused clock.
import { startGame, suite } from './harness.mjs';

const ONE_CRATE = { name: 'TEST', ammo: 5, depth: 1, rows: ['C'] };

async function clearOneCrate(g) {
  const b = (await g.state()).blocks[0];
  await g.call('shootAt', b.x, b.y, b.z + 0.45);
  await g.advance(4);
  return g.state();
}

export default async function run() {
  const t = suite('progress');
  const g = await startGame({ save: { level: 3, coins: 0, stars: [3, 2, 1] } });
  const { page } = g;

  // The map shows the 3 cleared levels with their stars, the next one, and locked ones after it.
  await page.click('#levels-btn');
  const nodes = await page.$$eval('.map-node', (ns) => ns.map((n) => n.className + '|' + n.querySelectorAll('.map-stars i.on').length));
  t.check(nodes.length >= 10 && nodes.length % 5 === 0, `map has ${nodes.length} stops in whole rows`);
  t.check(nodes.slice(0, 3).map((n) => n.split('|')[1]).join() === '3,2,1', 'cleared levels show their best stars');
  t.check(nodes[3].includes('next') && nodes[4].includes('locked'), 'level 4 is next and level 5 is locked');
  t.check((await page.textContent('#map-total')) === '6', 'star total is 6');
  t.check(await page.$eval('#title-screen', (e) => e.classList.contains('hidden')), 'title is hidden behind the map');

  // Replaying level 2 with a better score pays only for the new star.
  await page.click('.map-node:nth-of-type(2)'); // the svg trail is the first child
  await g.advance(0.3);
  t.check((await g.state()).phase === 'playing', 'tapping a cleared level starts it');
  await g.call('custom', ONE_CRATE);
  await g.advance(1);
  // custom() builds the test crate in place of the current level, which is still level 2.
  let s = await clearOneCrate(g);
  let save = await g.call('save');
  t.check(s.phase === 'won', 'one-crate level is won');
  t.check(save.stars[1] === 3, 'level 2 best is now 3 stars');
  t.check((await page.textContent('#reward-amount')) === '+10', 'paid 10 for the 1 new star');
  t.check(save.level === 3, 'replaying an old level leaves progress where it was');

  // Replaying it again at the same stars pays nothing.
  await page.click('#replay-btn');
  await g.call('custom', ONE_CRATE);
  await g.advance(1);
  await clearOneCrate(g);
  t.check((await page.textContent('#reward-amount')) === '+0', 'same stars again: no star coins');
  t.check((await page.textContent('#reward-note')) === 'ALREADY ★★★', 'win card says it was already 3 stars');

  // The game clock stops while paused, so a running booster doesn't tick away.
  await page.click('#next-btn');
  await g.advance(0.5);
  const before = await g.call('time');
  await page.click('#pause-btn');
  await g.advance(3);
  t.check((await g.call('time')) === before, 'clock holds while paused');
  await page.click('#resume-btn');
  await g.advance(1);
  t.check(Math.abs((await g.call('time')) - before - 1) < 0.02, 'clock runs again after resume');

  // Home goes back to the next new level, not the one just replayed.
  await page.click('#pause-btn');
  await page.click('#home-btn');
  t.check((await page.textContent('#title-level')) === 'LEVEL 4', 'title points at level 4');
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
