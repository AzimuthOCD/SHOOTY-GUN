export type BoosterId = 'triple' | 'mega' | 'bomb' | 'rapid';
export type SkinSlot = 'ball' | 'trail' | 'gun';

/** Everything a player earns. Kid mode and the regular game each have their own. */
export interface Progress {
  level: number;
  coins: number;
  boosters: Record<BoosterId, number>;
  /** Best stars per level (by index). 0 or missing: not cleared yet. */
  stars: number[];
  /** Shop items bought, by id. */
  owned: string[];
  /** What's switched on in each shop slot. */
  skins: Record<SkinSlot, string>;
}

/** The progress of whichever mode is on sits right here; the other mode's is in `parked`. */
export interface SaveData extends Progress {
  sound: boolean;
  music: boolean;
  /** Unlimited ammo and boosters. Turning it off takes a grown-up math check. */
  kidMode: boolean;
  parked: Progress;
}

const KEY = 'shooty-gun-save-v1';

const fresh = (): Progress => ({
  level: 0,
  coins: 0,
  boosters: { triple: 2, mega: 2, bomb: 2, rapid: 2 },
  stars: [],
  owned: [],
  skins: { ball: 'iron', trail: 'classic', gun: 'black' },
});

function readProgress(data: Partial<Progress>): Progress {
  const d = fresh();
  return {
    level: Math.max(0, Math.floor(Number(data.level) || 0)),
    coins: Math.max(0, Math.floor(Number(data.coins) || 0)),
    boosters: { ...d.boosters, ...(data.boosters ?? {}) },
    stars: Array.isArray(data.stars) ? data.stars.map((n) => Math.max(0, Math.min(3, Number(n) || 0))) : [],
    owned: Array.isArray(data.owned) ? data.owned.map(String) : [],
    skins: { ...d.skins, ...(data.skins ?? {}) },
  };
}

export function load(): SaveData {
  let data: Partial<SaveData> = {};
  try {
    data = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<SaveData>;
  } catch {
    // Unreadable save: start over.
  }
  const sound = data.sound ?? true;
  return {
    ...readProgress(data),
    sound,
    // Someone who had the sound off doesn't want a surprise tune.
    music: data.music ?? sound,
    kidMode: data.kidMode ?? false,
    // Saves from before the split had one shared progress: both modes start from it, so nobody loses anything.
    parked: readProgress(data.parked ?? data),
  };
}

/** Turns kid mode on or off, putting one mode's progress away and getting the other's out. */
export function switchMode(data: SaveData, kid: boolean) {
  if (data.kidMode === kid) return;
  const current = readProgress(data);
  Object.assign(data, data.parked);
  data.parked = current;
  data.kidMode = kid;
}

export function save(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private mode or storage full: progress just won't persist.
  }
}
