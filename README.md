# SHOOTY GUN!

A physics knockdown game for the web, built for iPad. Tap where you want the
ball to land, the gun works out the arc, and you knock every block off the
floating rock before you run out of ammo.

## Play

```bash
npm install
npm run dev      # opens on your LAN too, so you can load it on the iPad
npm run build    # production build in dist/
```

On the iPad, open the dev URL (or the GitHub Pages URL) in Safari, then
Share > Add to Home Screen for a full screen, app-like version.

## How it plays

- **Aim:** touch and drag. Dots preview the arc. Let go to fire.
- **Win:** clear every block off the rock. Anything that falls off counts.
- **Ammo:** limited per level. Stars depend on how much you have left.
- **Coins:** +1 per block, plus a bonus on clear. Spend them on boosters or
  +5 ammo when you run dry.

### Blocks

| Block  | Behavior                         |
| ------ | -------------------------------- |
| Crate  | Standard                         |
| Plank  | Long, thin shelf                 |
| Stone  | Heavy, hard to shift             |
| Glass  | Shatters on any decent hit       |
| Barrel | Round, rolls off                 |
| TNT    | Explodes when hit, chains        |

### Boosters

| Booster | Effect                                   |
| ------- | ---------------------------------------- |
| Triple  | Next shot fires three balls              |
| Mega    | Next ball is huge and heavy              |
| Bomb    | Next ball explodes on impact             |
| Rapid   | 6 seconds of free auto-fire, hold to shoot |

You start with 2 of each. When one runs out, tap it to buy another for 40 coins.

## Code map

- `src/main.ts`: game loop, physics (Matter.js), input, boosters, screens
- `src/render.ts`: all canvas drawing (backdrop, gun, blocks, particles)
- `src/levels.ts`: ASCII level layouts plus an endless generator after level 12
- `src/audio.ts`: synthesized sound effects (no audio files)
- `src/storage.ts`: progress saved to localStorage

### Adding a level

Levels are ASCII, top row first, bottom row sits on the rock:

```
C crate   S stone   G glass   B barrel   T TNT   = plank   . empty
```

```ts
{ ammo: 10, rows: ['..C..', '.CCC.', 'CCCCC'] }
```

### Console helpers

```js
shootyGun.level(7)   // jump to a level
shootyGun.coins(500) // set coins
```

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every
push to `main`. Turn it on once under Settings > Pages > Source: GitHub Actions.
