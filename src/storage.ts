export type BoosterId = 'triple' | 'mega' | 'bomb' | 'rapid';

export interface SaveData {
  level: number;
  coins: number;
  sound: boolean;
  /** Unlimited ammo and boosters. Turning it off takes a grown-up math check. */
  kidMode: boolean;
  boosters: Record<BoosterId, number>;
  /** Best stars per level (by index). 0 or missing: not cleared yet. */
  stars: number[];
}

const KEY = 'shooty-gun-save-v1';

const DEFAULTS: SaveData = {
  level: 0,
  coins: 0,
  sound: true,
  kidMode: false,
  boosters: { triple: 2, mega: 2, bomb: 2, rapid: 2 },
  stars: [],
};

export function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const data = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...structuredClone(DEFAULTS),
      ...data,
      boosters: { ...DEFAULTS.boosters, ...(data.boosters ?? {}) },
      stars: Array.isArray(data.stars) ? data.stars.map((n) => Math.max(0, Math.min(3, Number(n) || 0))) : [],
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function save(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private mode or storage full: progress just won't persist.
  }
}
