export interface WeaponDef {
  id: 'melee' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'plasma';
  slot: number;
  category: string;
  name: string;
  shortName: string;
  svgPath: string;
  damage: number;
  fireRateMs: number;
  auto: boolean;
  magSize: number;
  reloadSec: number;
  spCost: number;
  spGainOnHit: number;
  pellets: number;
  spreadPx: number;
  armorMult: number;
  staggerMult: number;
  recoil: number;
  color: number;
  hexColor: string;
  desc: string;
}

export const WEAPON_SVGS: Record<WeaponDef['id'], string> = {
  melee:
    '<path d="M5 14h10v5H5zM7 14V9h2v5M10 14V7h2v7M13 14V9h2v5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  pistol:
    '<path d="M3 8h15l2 3h-6l-1 3H9l-1 6H5l1.5-9H3z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
  smg: '<path d="M2 9h14v4H11l-1 6H7l1-6H5v4H2zM16 10h5v2h-5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
  shotgun:
    '<path d="M2 10h19v2.5H13l-2 4.5H7l2-4.5H2zM6 12.5h5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
  rifle:
    '<path d="M2 10h16l3 1v2h-3l-2 1v5h-3v-5H8l-2 4H3l2-5H2z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
  plasma:
    '<path d="M2 10h14l4 2-4 2H9l-1.5 5H5l1.5-5H2zM18 8l3-2M18 16l3 2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
};

export const DISPOSABLE_ORDNANCE = {
  id: 'rpg' as const,
  name: '戰術破甲 RPG',
  initialCharges: 2,
  damage: 320,
  splashRadius: 190,
  svgPath: '<path d="M3 10h14l4 2-4 2H3zM8 14v4M13 14v3" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
};

export function getWeaponSvgHtml(id: WeaponDef['id'], size = 18): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${WEAPON_SVGS[id]}</svg>`;
}

/**
 * 6 大戰術武器：採用原版向量線條圖示（無 Emoji）
 */
export const WEAPONS: WeaponDef[] = [
  {
    id: 'melee',
    slot: 1,
    category: '近戰 / 雙手',
    name: '雙手連拳・藍白拖',
    shortName: '雙手/拖鞋',
    svgPath: WEAPON_SVGS.melee,
    damage: 48,
    fireRateMs: 250,
    auto: true,
    magSize: 99,
    reloadSec: 0.4,
    spCost: 0,
    spGainOnHit: 10,
    pellets: 1,
    spreadPx: 0,
    armorMult: 1.1,
    staggerMult: 1.5,
    recoil: 18,
    color: 0xfbbf24,
    hexColor: '#fbbf24',
    desc: '免換彈！左右開弓＋台灣神兵藍白拖重擊，快速回 SP。',
  },
  {
    id: 'pistol',
    slot: 2,
    category: '手槍',
    name: '戰術沙鷹手槍',
    shortName: '戰術手槍',
    svgPath: WEAPON_SVGS.pistol,
    damage: 45,
    fireRateMs: 200,
    auto: true,
    magSize: 12,
    reloadSec: 0.85,
    spCost: 0,
    spGainOnHit: 6,
    pellets: 1,
    spreadPx: 3,
    armorMult: 1.0,
    staggerMult: 1.45,
    recoil: 12,
    color: 0xe2e8f0,
    hexColor: '#e2e8f0',
    desc: '精準點射紅圈弱點，換彈極快且命中穩定回 SP。',
  },
  {
    id: 'smg',
    slot: 3,
    category: '衝鋒槍',
    name: 'MP9 極速衝鋒槍',
    shortName: '衝鋒槍',
    svgPath: WEAPON_SVGS.smg,
    damage: 20,
    fireRateMs: 80,
    auto: true,
    magSize: 32,
    reloadSec: 1.2,
    spCost: 0,
    spGainOnHit: 3,
    pellets: 1,
    spreadPx: 16,
    armorMult: 0.85,
    staggerMult: 1.25,
    recoil: 6,
    color: 0x93c5fd,
    hexColor: '#93c5fd',
    desc: '超高射速掃射，專用來瞬間擊落魔法彈幕與攔截飛彈。',
  },
  {
    id: 'shotgun',
    slot: 4,
    category: '霰彈槍',
    name: '破門鎮暴霰彈槍',
    shortName: '霰彈槍',
    svgPath: WEAPON_SVGS.shotgun,
    damage: 24,
    fireRateMs: 580,
    auto: true,
    magSize: 6,
    reloadSec: 1.45,
    spCost: 0,
    spGainOnHit: 4,
    pellets: 7,
    spreadPx: 42,
    armorMult: 1.75,
    staggerMult: 1.5,
    recoil: 24,
    color: 0xfca5a5,
    hexColor: '#fca5a5',
    desc: '一次 7 發鋼珠，對機械部位造成 1.75x 破甲！',
  },
  {
    id: 'rifle',
    slot: 5,
    category: '突擊步槍',
    name: 'M416 重型突擊步槍',
    shortName: '突擊步槍',
    svgPath: WEAPON_SVGS.rifle,
    damage: 34,
    fireRateMs: 115,
    auto: true,
    magSize: 28,
    reloadSec: 1.35,
    spCost: 0,
    spGainOnHit: 3.5,
    pellets: 1,
    spreadPx: 8,
    armorMult: 1.2,
    staggerMult: 1.4,
    recoil: 9,
    color: 0x86efac,
    hexColor: '#86efac',
    desc: '全自動穩定輸出，中遠距離壓制 Boss 本體主力槍械。',
  },
  {
    id: 'plasma',
    slot: 6,
    category: '未來能量',
    name: 'X-99 未來電漿脈衝槍',
    shortName: '電漿槍',
    svgPath: WEAPON_SVGS.plasma,
    damage: 56,
    fireRateMs: 165,
    auto: true,
    magSize: 20,
    reloadSec: 1.3,
    spCost: 0,
    spGainOnHit: 5,
    pellets: 1,
    spreadPx: 2,
    armorMult: 1.65,
    staggerMult: 1.75,
    recoil: 10,
    color: 0x06b6d4,
    hexColor: '#06b6d4',
    desc: '未來高能電漿光束！專破 Boss 護甲與快速削弱架勢條。',
  },
];
