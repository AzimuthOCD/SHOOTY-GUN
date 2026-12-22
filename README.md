# SHOOTY GUN!

An Arizona Christmas 3D physics knockdown game for the web, built for iPad.
You stand behind a googly-eyed blaster in a Santa hat, out in the desert at
dusk among saguaros in string lights, luminarias and a tumbleweed snowman, tap where you want the ball to land, the gun works out
the arc, and you knock every block off the floating rock before you run out
of ammo.

Built with [Three.js](https://threejs.org) for rendering and
[Rapier](https://rapier.rs) for physics.

## Play

```bash
npm install
npm run dev      # opens on your LAN too, so you can load it on the iPad
npm run build    # production build in dist/
```

On the iPad, open https://azimuthocd.github.io/SHOOTY-GUN/ in Safari, then
Share > Add to Home Screen for a full screen, app-like version.

### Updates

Home-screen web apps can hang on to an old copy. The title screen has an
**UPDATE** button (also in the pause menu) that checks `version.json` for a
newer build and reloads into it. It turns green with a NEW badge on its own
when a newer build is published. The build id is shown in the bottom-left of
the title screen.

## How it plays

- **Aim:** touch and drag. Dots preview the arc. Let go to fire.
- **Win:** clear every block off the rock. Anything that falls off counts.
- **Ammo:** limited per level. Stars depend on how much you have left.
- **Coins:** +1 per block, plus a bonus on clear. Spend them on boosters or
  +5 ammo when you run dry.

### Blocks

| Block (code) | Looks like      | Behavior                         |
| ------------ | --------------- | -------------------------------- |
| Crate `C`    | Wrapped present | Standard                         |
| Plank `=`    | Shelf in lights | Long, thin shelf                 |
| Stone `S`    | Adobe brick     | Heavy, hard to shift             |
| Glass `G`    | Ice block       | Shatters on any decent hit       |
| Drum `B`     | Candy-cane drum | Upright cylinder, tips and rolls |
| TNT `T`      | TNT with holly  | Explodes when hit, chains        |

### Boosters

| Booster | Effect                                   |
| ------- | ---------------------------------------- |
| Triple  | Next shot fires three balls              |
| Mega    | Next ball is huge and heavy              |
| Bomb    | Next ball explodes on impact             |
| Rapid   | 6 seconds of free auto-fire, hold to shoot |

You start with 2 of each. When one runs out, tap it twice to buy another for 40 coins.

## Code map

- `src/main.ts`: game loop, physics (Rapier), aiming, boosters, screens
- `src/scene.ts`: the 3D scene: camera, lights, desert, floating rock, gun model, effects
- `src/textures.ts`: block, sand and sky textures painted on canvases at startup
- `src/levels.ts`: ASCII level layouts plus an endless generator after level 12
- `src/audio.ts`: synthesized sound effects (no audio files)
- `src/storage.ts`: progress saved to localStorage

### Adding a level

Levels are the tower's front view in ASCII, top row first, bottom row on the
rock. `depth` extrudes every block backward, so depth 2 makes it two deep:

```
C crate   S stone   G glass   B drum   T TNT   = plank   . empty
```

```ts
{ ammo: 10, depth: 2, rows: ['..C..', '.CCC.', 'CCCCC'] }
```

### Console helpers

```js
shootyGun.level(7)   // jump to a level
shootyGun.coins(500) // set coins
shootyGun.shootAt(0, 5, -13.5) // fire at a world point
```

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every
push to `main`. Turn it on once under Settings > Pages > Source: GitHub Actions.

## Kid mode

Christmas Eve in the desert, with unlimited ammo and boosters. Bonk every Grumpkin to win; the blocks
can stay. They hop, duck, tease and steal presents, and every tenth level has a boss with a crown.
Kid mode keeps its own level, stars, coins and shop items.

## Shop, music and offline

- Coins buy looks for the ball, its trail and the rifle (`src/shop.ts`). None of it changes a shot.
- Music is synthesized (`src/music.ts`): an original desert tune, and public domain carols in kid mode.
- After one visit online the game opens without internet (`src/sw.js`, filled in by `vite.config.ts`).
- Ammo and par for levels 1 to 54 come from measured shot counts (`FEWEST` in `src/levels.ts`).
