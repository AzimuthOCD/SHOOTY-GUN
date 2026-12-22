// Kid mode: its own progress, Grumpkins as the whole goal, their antics, the boss, and the win card.
import { startGame, suite } from './harness.mjs';

export default async function run() {
  const t = suite('kid');
  // An old save, from when both modes shared one progress.
  const g = await startGame({ save: { level: 4, coins: 100, stars: [3, 2, 1, 1] } });
  const { page } = g;
  const grumps = (lively) => g.call("grumps", ...(lively === undefined ? [] : [lively]));
  await page.click('#title-kid-btn');
  let save = await g.call('save');
  t.check(save.kidMode && save.level === 4 && save.parked.level === 4 && save.coins === 100 && save.parked.coins === 100, 'an old shared save carries over to both modes');

  // Bonk every Grumpkin with straight shots; the blocks can stay.
  const bonkAll = () =>
    page.evaluate(() => {
      const s = window.shootyGun;
      let shots = 0;
      for (; shots < 120 && s.state().phase === 'playing' && s.grumps().left; shots++) {
        const b = s.state().blocks.find((q) => q.kind === 'grump');
        if (b) s.shootAt(b.x, b.y, b.z);
        s.advance(0.5);
      }
      s.advance(3);
      return shots;
    });
  await g.call('killCam', false);
  await g.call('level', 5);
  await g.advance(0.5);
  const start = await grumps();
  t.check(start.left === start.total && start.total === start.modes.length + start.queue && start.queue >= 2, `level 5 starts with ${start.modes.length} out and ${start.queue} to come`);
  t.check((await page.textContent('#grumps-left')) === String(start.left), 'the counter shows how many are left');
  await bonkAll();
  let s = await g.state();
  t.check(s.phase === 'won' && s.blocks.length > 0, `won with ${s.blocks.length} blocks still standing`);
  t.check((await page.$$eval('#stars .on', (e) => e.length)) === 3, 'always three stars');
  t.check((await page.textContent('#par-line')).includes(`${start.total} GRUMPKINS`), 'card counts Grumpkins, not par');
  save = await g.call('save');
  t.check(save.level === 5 && save.parked.level === 4 && save.parked.stars[4] === undefined && save.parked.coins === 100, "the regular game's level, stars and coins didn't move");

  // Antics
  await g.call('level', 5);
  await g.advance(0.5);
  const crates = (await g.state()).blocks.filter((b) => b.kind === 'crate').length;
  t.check(await g.call('steal'), 'one grabs a present');
  await g.advance(0.5);
  let m = await grumps();
  t.check(m.modes.includes('flee') && (await g.state()).blocks.filter((b) => b.kind === 'crate').length === crates - 1, 'and runs with it');
  const total = m.total;
  await g.advance(2);
  m = await grumps();
  t.check(m.left === total, "getting away doesn't count as bonked");
  const seen = new Set();
  for (let i = 0; i < 80; i++) {
    await g.advance(0.5);
    for (const k of (await grumps()).modes) seen.add(k);
  }
  t.check(seen.has('hop') && seen.has('duck'), `left alone they ${[...seen].join(', ')}`);
  t.check((await g.state()).phase === 'playing', 'the level never ends by itself');

  // Boss
  await grumps(false);
  await g.call('level', 10);
  await g.advance(0.5);
  m = await grumps();
  t.check(m.boss === 6, 'level 10 has a boss with 6 hits in it');
  const big = await page.evaluate(() => {
    const s = window.shootyGun;
    const b = s.state().blocks.filter((q) => q.kind === 'grump').sort((x, y) => y.z - x.z)[0];
    s.shootAt(b.x, b.y, b.z);
    s.advance(0.3);
    return s.grumps().boss;
  });
  t.check(big === 5, 'one shot takes one off');
  await grumps(true);
  await bonkAll();
  t.check((await g.state()).phase === 'won', 'the boss level can be won');

  // Leaving kid mode brings the regular game back where it was.
  await page.click('#next-btn');
  await page.click('#pause-btn');
  await page.click('#kid-btn');
  const [a, b] = (await page.textContent('#gate-problem')).match(/\d+/g).map(Number);
  await page.fill('#gate-input', String(a * b));
  await page.click('#gate-check');
  save = await g.call('save');
  s = await g.state();
  t.check(!save.kidMode && save.level === 4 && save.coins === 100 && save.parked.level === 10, 'back to the regular game: level 5, 100 coins');
  t.check(s.phase === 'playing' && !s.blocks.some((q) => q.kind === 'grump') && (await page.textContent('#level-label')).startsWith('LEVEL 5'), 'on its own level with no Grumpkins');
  t.check(g.errors.length === 0, `no page errors ${g.errors.join('; ')}`);
  await g.close();
  return t.done();
}
