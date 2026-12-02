import type { WeaponDef } from './weapons';

export type WeaponId = WeaponDef['id'];

export interface SaveData {
  credits: number;
  battleData: number;
  unlockedWeapons: WeaponId[];
  upgrades: {
    damageLv: number;
    spRegenLv: number;
    coverLv: number;
  };
  clears: Record<string, { count: number; bestSec: number | null }>;
}

const STORAGE_KEY = 'hateboss_save_v1';

export const WEAPON_UNLOCK_COSTS: Record<WeaponId, number> = {
  melee: 0,
  smg: 0,
  pistol: 120,
  shotgun: 220,
  rifle: 320,
  plasma: 450,
};

export function createDefaultSave(): SaveData {
  return {
    credits: 0,
    battleData: 0,
    unlockedWeapons: ['melee', 'smg'],
    upgrades: {
      damageLv: 0,
      spRegenLv: 0,
      coverLv: 0,
    },
    clears: {},
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    return {
      credits: typeof parsed.credits === 'number' ? parsed.credits : def.credits,
      battleData: typeof parsed.battleData === 'number' ? parsed.battleData : def.battleData,
      unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
        ? (Array.from(new Set(['melee', 'smg', ...parsed.unlockedWeapons])) as WeaponId[])
        : def.unlockedWeapons,
      upgrades: {
        damageLv: parsed.upgrades?.damageLv ?? 0,
        spRegenLv: parsed.upgrades?.spRegenLv ?? 0,
        coverLv: parsed.upgrades?.coverLv ?? 0,
      },
      clears: parsed.clears && typeof parsed.clears === 'object' ? parsed.clears : {},
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // 忽略隱私模式寫入失敗
  }
}

export function getDamageMult(save: SaveData): number {
  return 1 + save.upgrades.damageLv * 0.1;
}

export function getSpRegenRate(save: SaveData): number {
  return 8 * (1 + save.upgrades.spRegenLv * 0.15);
}

export function getMaxCoverHp(save: SaveData): number {
  return 150 + save.upgrades.coverLv * 25;
}

export function getUpgradeCost(level: number): number {
  return 100 + level * 80;
}

export function recordBattleRewards(
  save: SaveData,
  personaId: string,
  victory: boolean,
  damageDealt: number,
  elapsedSec: number
): { earnedCredits: number; earnedData: number; isNewBest: boolean } {
  const baseCredits = Math.max(25, Math.min(180, Math.round(damageDealt / 18)));
  const earnedCredits = victory ? baseCredits + 120 : baseCredits;
  const earnedData = victory ? 100 : Math.max(20, Math.round(baseCredits * 0.5));

  save.credits += earnedCredits;
  save.battleData += earnedData;

  let isNewBest = false;
  if (victory) {
    const prev = save.clears[personaId] ?? { count: 0, bestSec: null };
    const nextBest = prev.bestSec === null ? elapsedSec : Math.min(prev.bestSec, elapsedSec);
    isNewBest = prev.bestSec === null || elapsedSec < prev.bestSec;
    save.clears[personaId] = {
      count: prev.count + 1,
      bestSec: Number(nextBest.toFixed(1)),
    };
  }

  persistSave(save);
  return { earnedCredits, earnedData, isNewBest };
}
