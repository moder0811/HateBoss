/**
 * @file weapons.js
 * @description 壓力爆破 FPS — GTA 風格武器分類與數值定義表
 * 📌 功能意圖：對齊 GTA 武器輪盤分類（近戰雙手、手槍、衝鋒槍、霰彈槍、突擊步槍、
 *    投擲爆裂物、重型火箭筒、未來科技武器），統一管理射速、傷害、SP 消耗與後座力參數。
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  Game.WEAPONS = [
    {
      id: 'melee',
      slot: 1,
      category: '近戰 / 雙手',
      name: '雙手連拳・藍白拖',
      shortName: '雙手/拖鞋',
      icon: '🥊',
      damage: 42,
      fireRateMs: 260,
      auto: false,
      spCost: 0,
      spGainOnHit: 8,
      pellets: 1,
      spread: 0,
      recoil: 26,
      shake: 7,
      rangeLimit: 0.65,
      color: '#fbbf24',
      desc: '零消耗！近身雙手狂扁與藍白拖重擊，命中額外回復技能值。'
    },
    {
      id: 'pistol',
      slot: 2,
      category: '手槍',
      name: '戰術沙鷹手槍',
      shortName: '戰術手槍',
      icon: '🔫',
      damage: 38,
      fireRateMs: 210,
      auto: false,
      spCost: 0,
      spGainOnHit: 5,
      pellets: 1,
      spread: 4,
      recoil: 18,
      shake: 5,
      color: '#e2e8f0',
      desc: '精準點射爆頭倍率高，命中可快速累積技能值。'
    },
    {
      id: 'smg',
      slot: 3,
      category: '衝鋒槍',
      name: 'MP9 極速衝鋒槍',
      shortName: '衝鋒槍',
      icon: '💨',
      damage: 18,
      fireRateMs: 85,
      auto: true,
      spCost: 0,
      spGainOnHit: 2.5,
      pellets: 1,
      spread: 18,
      recoil: 8,
      shake: 3,
      color: '#93c5fd',
      desc: '超高射速掃射，專門用來瞬間清空老闆派來的小弟與親友團。'
    },
    {
      id: 'shotgun',
      slot: 4,
      category: '霰彈槍',
      name: '破門鎮暴霰彈槍',
      shortName: '霰彈槍',
      icon: '💥',
      damage: 24,
      fireRateMs: 620,
      auto: false,
      spCost: 0,
      spGainOnHit: 3,
      pellets: 7,
      spread: 42,
      recoil: 42,
      shake: 14,
      color: '#fca5a5',
      desc: '一次噴出 7 發鋼珠，強大擊退與螢幕震動，近距離轟爆超爽快。'
    },
    {
      id: 'rifle',
      slot: 5,
      category: '突擊步槍',
      name: 'M416 重型突擊步槍',
      shortName: '突擊步槍',
      icon: '🎯',
      damage: 30,
      fireRateMs: 120,
      auto: true,
      spCost: 0,
      spGainOnHit: 3,
      pellets: 1,
      spread: 9,
      recoil: 13,
      shake: 5,
      color: '#86efac',
      desc: '全自動穩定輸出，中遠距離壓制敵方彈幕與本體的主力槍械。'
    },
    {
      id: 'grenade',
      slot: 6,
      category: '投擲爆裂物',
      name: 'MK2 高爆破片手榴彈',
      shortName: '手榴彈',
      icon: '💣',
      damage: 175,
      fireRateMs: 650,
      auto: false,
      spCost: 22,
      spGainOnHit: 0,
      pellets: 1,
      spread: 0,
      recoil: 24,
      shake: 22,
      aoeRadius: 190,
      color: '#fb923c',
      desc: '消耗 22 技能值！拋物線投擲，落地或直擊引爆大範圍衝擊波。'
    },
    {
      id: 'rpg',
      slot: 7,
      category: '重武器',
      name: 'RPG-7 毀滅火箭筒',
      shortName: '火箭筒',
      icon: '🚀',
      damage: 280,
      fireRateMs: 850,
      auto: false,
      chargeable: true,
      chargeTimeMs: 700,
      spCost: 38,
      spGainOnHit: 0,
      pellets: 1,
      spread: 0,
      recoil: 52,
      shake: 30,
      aoeRadius: 240,
      color: '#ef4444',
      desc: '消耗 38 技能值！發射拖尾導引火箭，毀天滅地炸飛全場敵人。'
    },
    {
      id: 'plasma',
      slot: 8,
      category: '未來武器',
      name: 'X-99 電漿脈衝步槍',
      shortName: '電漿槍',
      icon: '⚡',
      damage: 46,
      fireRateMs: 135,
      auto: true,
      spCost: 7,
      spGainOnHit: 0,
      pellets: 1,
      spread: 3,
      recoil: 7,
      shake: 4,
      color: '#22d3ee',
      desc: '未來科技！消耗 7 技能值/發，零重力高能電漿連發，暴擊率加成。'
    },
    {
      id: 'railgun',
      slot: 9,
      category: '未來武器',
      name: 'HYPER-V 軌道電磁砲',
      shortName: '電磁砲',
      icon: '☄️',
      damage: 320,
      fireRateMs: 900,
      auto: false,
      chargeable: true,
      chargeTimeMs: 750,
      spCost: 35,
      spGainOnHit: 0,
      pellets: 1,
      spread: 0,
      recoil: 44,
      shake: 24,
      piercing: true,
      color: '#a855f7',
      desc: '未來科技！消耗 35 技能值，瞬間貫穿所有小弟與擋箭牌直擊本體！'
    },
    {
      id: 'minigun',
      slot: 10,
      airdropOnly: true,
      category: '空投限定・重火力',
      name: 'M134 裁員六管加特林',
      shortName: '加特林',
      icon: '🔥',
      damage: 24,
      fireRateMs: 48,
      auto: true,
      spCost: 0,
      spGainOnHit: 2,
      pellets: 1,
      spread: 14,
      recoil: 6,
      shake: 2.5,
      color: '#fbbf24',
      desc: '空投限定！零消耗極限狂射 20 發/秒，瞬間撕碎飛彈與小弟！'
    },
    {
      id: 'nuke',
      slot: 11,
      airdropOnly: true,
      category: '空投限定・終極兵器',
      name: '☢️ 離職信終極核彈',
      shortName: '離職核彈',
      icon: '☢️',
      damage: 460,
      fireRateMs: 1100,
      auto: false,
      chargeable: true,
      chargeTimeMs: 650,
      spCost: 55,
      spGainOnHit: 0,
      pellets: 1,
      spread: 0,
      recoil: 60,
      shake: 36,
      aoeRadius: 320,
      color: '#facc15',
      desc: '空投限定！蓄力轟出全場毀滅核爆，瞬間清場並重創魔王！'
    }
  ];

  Game.WEAPON_SVGS = {
    melee: '<path d="M5 14h10v5H5zM7 14V9h2v5M10 14V7h2v7M13 14V9h2v5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    pistol: '<path d="M3 8h15l2 3h-6l-1 3H9l-1 6H5l1.5-9H3z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    smg: '<path d="M2 9h14v4H11l-1 6H7l1-6H5v4H2zM16 10h5v2h-5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    shotgun: '<path d="M2 10h19v2.5H13l-2 4.5H7l2-4.5H2zM6 12.5h5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    rifle: '<path d="M2 10h16l3 1v2h-3l-2 1v5h-3v-5H8l-2 4H3l2-5H2z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    grenade: '<circle cx="12" cy="14" r="6" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M10 8V5h4v3M14 5l3 2" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
    rpg: '<path d="M3 10h14l4 2-4 2H3zM8 14v4M13 14v3" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
    plasma: '<path d="M2 11h13l4-2v6l-4-2H2zM19 12h3M7 8v8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    railgun: '<path d="M2 10h19M2 14h19M5 8v8M11 8v8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
    minigun: '<path d="M2 9h18M2 12h20M2 15h18M6 7v10M15 7v10" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
    nuke: '<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 3v4M4.2 16.5l3.5-2M19.8 16.5l-3.5-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };

  Game.getWeaponSvg = function (id, size = 18) {
    const inner = Game.WEAPON_SVGS[id] || Game.WEAPON_SVGS.pistol;
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  };

  Game.getWeaponBySlot = function (slot) {
    return Game.WEAPONS.find((w) => w.slot === slot) || Game.WEAPONS[1];
  };

  /**
   * 決戰時刻風格 4 大戰術外掛套件（射爆補給無人機隨機取得）
   */
  Game.ATTACHMENTS = [
    {
      id: 'optic',
      name: '光學全息瞄準鏡',
      short: '🔭 光學鏡',
      color: '#ef4444',
      desc: '爆頭暴擊 +35%、散射減半、強化紅外雷射瞄準線'
    },
    {
      id: 'mag',
      name: '高壓擴容彈匣',
      short: '🔋 擴容彈匣',
      color: '#22c55e',
      desc: '全武器射速 +25%、技能值自動回復 +5/秒'
    },
    {
      id: 'ubgl',
      name: '下掛式榴彈發射器',
      short: '💣 榴彈外掛',
      color: '#f97316',
      desc: '每射擊 4 次自動免費附掛發射一顆迷你爆破榴彈'
    },
    {
      id: 'stock',
      name: '重型戰術槍托',
      short: '🦾 戰術槍托',
      color: '#38bdf8',
      desc: '後座力與螢幕震動降低 50%，彈道極致穩定'
    }
  ];
})(window);
