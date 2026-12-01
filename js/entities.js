/**
 * @file entities.js
 * @description 壓力爆破 FPS — 5 大 Boss 人設、三階段變身定義與勇者鬥惡龍三階魔法升級表
 * 📌 功能意圖：提供「慣老闆、小氣 CEO、刁鑽扣薪 HR、打小報告同事、傲嬌女友」五大敵人，
 *    各自擁有專屬道具、小弟陣容與三階段變身後的血量爆發、多連發高級元素魔法。
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  /**
   * 勇者鬥惡龍三階段元素魔法升級表 (Phase 1 -> Phase 2 -> Phase 3)
   */
  Game.MAGIC_TIERS = {
    1: [
      { id: 'fire', dqName: 'メラ・火球', coreColor: '#fef08a', midColor: '#f97316', glowColor: '#ef4444', damage: 11, speed: 0.44, radius: 22, sfxText: 'メラ!!' },
      { id: 'thunder', dqName: 'デイン・閃電', coreColor: '#ffffff', midColor: '#38bdf8', glowColor: '#facc15', damage: 12, speed: 0.48, radius: 22, sfxText: 'デイン!!' },
      { id: 'ice', dqName: 'ヒャド・冰彈', coreColor: '#f0f9ff', midColor: '#22d3ee', glowColor: '#0284c7', damage: 10, speed: 0.42, radius: 22, sfxText: 'ヒャド!!' }
    ],
    2: [
      { id: 'fire', dqName: 'メラミ・爆炎', coreColor: '#ffffff', midColor: '#ea580c', glowColor: '#dc2626', damage: 15, speed: 0.50, radius: 27, sfxText: 'メラミ!!' },
      { id: 'thunder', dqName: 'ライデイン・狂雷', coreColor: '#ffffff', midColor: '#facc15', glowColor: '#f59e0b', damage: 16, speed: 0.55, radius: 27, sfxText: 'ライデイン!!' },
      { id: 'ice', dqName: 'ヒャダルコ・凍嵐', coreColor: '#ffffff', midColor: '#06b6d4', glowColor: '#1d4ed8', damage: 14, speed: 0.49, radius: 27, sfxText: 'ヒャダルコ!!' }
    ],
    3: [
      { id: 'fire', dqName: 'メラゾーマ・獄炎', coreColor: '#ffffff', midColor: '#dc2626', glowColor: '#f59e0b', damage: 20, speed: 0.56, radius: 33, sfxText: 'メラゾーマ!!' },
      { id: 'thunder', dqName: 'ギガデイン・天雷', coreColor: '#ffffff', midColor: '#fef08a', glowColor: '#eab308', damage: 22, speed: 0.62, radius: 33, sfxText: 'ギガデイン!!' },
      { id: 'dark', dqName: 'ザラキ・絕望咒', coreColor: '#fae8ff', midColor: '#a855f7', glowColor: '#6b21a8', damage: 22, speed: 0.54, radius: 34, sfxText: 'ザラキ!!' }
    ]
  };

  Game.PERSONAS = {
    boss: {
      id: 'boss',
      title: '慣老闆',
      defaultName: '陳總 / 慣老闆',
      maxHp: 2200,
      coatColor: '#1e293b',
      accentColor: '#dc2626',
      propType: 'whip',
      mangaAura: 'ゴゴゴゴ...',
      phaseNames: ['常態壓榨型態', '🔥 狂暴加班型態', '💀 血汗魔王降臨'],
      attackLabels: ['週五17:59急件!', '共體時艱!', '能者多勞!', '明天早上要!', '這很簡單吧?'],
      hitQuotes: ['你敢反抗?!', '年終不想要了?!', '這算哪門子態度!', '我要扣你績效!'],
      summonTitle: '🚨 老闆烙人啦！召喚狗腿小弟護駕！',
      minions: [
        { name: '狗腿特助', hp: 160, color: '#334155', quote: '老闆說的都對！' },
        { name: '爆肝實習生', hp: 120, color: '#475569', quote: '我免費加班我驕傲！' },
        { name: '加班監工', hp: 180, color: '#0f172a', quote: '燈沒關不准走！' }
      ]
    },
    ceo: {
      id: 'ceo',
      title: '小氣 CEO',
      defaultName: '鐵公雞 / 小氣 CEO',
      maxHp: 2500,
      coatColor: '#292524',
      accentColor: '#eab308',
      propType: 'goldbag',
      mangaAura: 'ギラギラ...',
      phaseNames: ['畫大餅型態', '💰 守財奴覺醒型態', '👑 黃金資本魔王'],
      attackLabels: ['今年沒年終!', '把冷氣關掉!', '衛生紙自己帶!', '股票換夢想!', '共體時艱啊!'],
      hitQuotes: ['別碰我的錢袋!', '電費很貴知道嗎!', '再吵連茶水間都鎖起來!', '裁員名單加一!'],
      summonTitle: '🚨 小氣 CEO 喊出董事會保鑣與畫大餅顧問！',
      minions: [
        { name: '畫大餅顧問', hp: 170, color: '#78350f', quote: '公司明年就上市了！' },
        { name: '省電稽查員', hp: 140, color: '#451a03', quote: '誰敢偷充手機電！' },
        { name: '董事會保鑣', hp: 210, color: '#1c1917', quote: '預算全部砍半！' }
      ]
    },
    hr: {
      id: 'hr',
      title: '刁鑽扣薪 HR',
      defaultName: '扣薪魔 / 刁鑽 HR',
      maxHp: 2300,
      coatColor: '#4c0519',
      accentColor: '#fb7185',
      propType: 'stamp',
      mangaAura: 'ピキピキ...',
      phaseNames: ['假單刁難型態', '📛 扣薪審判型態', '⚖️ 考勤死神降臨'],
      attackLabels: ['遲到1分扣半天!', '特休不准請!', '這是責任制!', '證明哪裡不舒服!', '考績打丙等!'],
      hitQuotes: ['我要記你曠職!', '請假單退回重寫!', '這不符合公司規章!', '約談警告一次!'],
      summonTitle: '🚨 刁鑽 HR 啟動考勤稽核與條款大軍！',
      minions: [
        { name: '打卡鐘幽靈', hp: 150, color: '#881337', quote: '09:00:01 遲到！扣薪！' },
        { name: '假單碎紙機', hp: 160, color: '#9f1239', quote: '理由不夠充分，駁回！' },
        { name: '規章法務', hp: 190, color: '#4c0519', quote: '一切依法扣到底！' }
      ]
    },
    colleague: {
      id: 'colleague',
      title: '打小報告同事',
      defaultName: '抓耙仔 / 小報告同事',
      maxHp: 2000,
      coatColor: '#1f2937',
      accentColor: '#a855f7',
      propType: 'megaphone',
      mangaAura: 'コソコソ...',
      phaseNames: ['偷窺截圖型態', '📱 群組背刺型態', '🐍 萬惡甩鍋魔王'],
      attackLabels: ['主管你看他!', '他剛剛去廁所10分!', '這鍋是他寫的!', '我截圖存證了!', '我只是順便提一下!'],
      hitQuotes: ['你兇我我要跟主管講!', '我都有錄音喔!', '這不是我的鍋!', '你這樣很不合群!'],
      summonTitle: '🚨 打小報告同事拉攏雙面馬屁精與小帳圍毆！',
      minions: [
        { name: '雙面馬屁精', hp: 150, color: '#4c1d95', quote: '主管英明！都是他的錯！' },
        { name: '偷拍截圖機', hp: 130, color: '#581c87', quote: '已截圖傳給老闆！' },
        { name: '背刺匿名帳', hp: 150, color: '#3b0764', quote: '匿名信已寄出～' }
      ]
    },
    girlfriend: {
      id: 'girlfriend',
      title: '傲嬌女友',
      defaultName: '情緒勒索女友',
      maxHp: 2100,
      coatColor: '#831843',
      accentColor: '#f472b6',
      propType: 'hammer',
      mangaAura: 'ザワザワ...',
      phaseNames: ['冷戰嘟嘴型態', '💔 情緒勒索覺醒', '⚡ 雷霆女王降臨'],
      attackLabels: ['隨便你啊!', '我沒生氣!', '不愛我了嗎!', '別人的男友都...', '自己想錯在哪!'],
      hitQuotes: ['你竟然兇我?!', '叫我爸來評理!', '哼！分手啦！', '去跪算盤!'],
      summonTitle: '🚨 女友哭著打電話找家人親友團助陣啦！',
      minions: [
        { name: '嚴厲岳父', hp: 220, color: '#312e81', quote: '小子！敢欺負我女兒？' },
        { name: '碎念岳母', hp: 180, color: '#831843', quote: '我們家女兒這麼乖...' },
        { name: '閨蜜軍團', hp: 140, color: '#701a75', quote: '姊妹們幫她出氣！' }
      ]
    }
  };

  Game.createPresetFaceCanvas = function (personaId) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    ctx.fillStyle = personaId === 'girlfriend' ? '#ffe4e6' : '#fde68a';
    ctx.beginPath();
    ctx.arc(128, 134, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    if (personaId === 'boss' || personaId === 'ceo') {
      ctx.fillStyle = personaId === 'ceo' ? '#d4d4d8' : '#334155';
      ctx.beginPath();
      ctx.arc(46, 108, 26, 0, Math.PI * 2);
      ctx.arc(210, 108, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = personaId === 'ceo' ? '#eab308' : '#0f172a';
      ctx.lineWidth = 7;
      ctx.strokeRect(66, 98, 48, 34);
      ctx.strokeRect(142, 98, 48, 34);
      ctx.beginPath();
      ctx.moveTo(114, 112);
      ctx.lineTo(142, 112);
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(64, 84);
      ctx.lineTo(112, 96);
      ctx.moveTo(192, 84);
      ctx.lineTo(144, 96);
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(128, 178, 32, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (personaId === 'hr') {
      // 刁鑽 HR 盤髮與尖銳貓眼眼鏡
      ctx.fillStyle = '#4c0519';
      ctx.beginPath();
      ctx.arc(128, 72, 76, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(128, 28, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(58, 102);
      ctx.lineTo(112, 112);
      ctx.lineTo(106, 134);
      ctx.lineTo(66, 130);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(198, 102);
      ctx.lineTo(144, 112);
      ctx.lineTo(150, 134);
      ctx.lineTo(190, 130);
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = '#9f1239';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(96, 174);
      ctx.lineTo(160, 166);
      ctx.stroke();
    } else if (personaId === 'colleague') {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(128, 86, 88, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(90, 122, 14, 8, -0.2, 0, Math.PI * 2);
      ctx.ellipse(166, 122, 14, 8, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(128, 166, 34, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#4a044e';
      ctx.beginPath();
      ctx.arc(128, 92, 96, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(26, 92, 34, 110);
      ctx.fillRect(196, 92, 34, 110);
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(90, 126, 13, 0, Math.PI * 2);
      ctx.arc(166, 126, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(94, 121, 4, 0, Math.PI * 2);
      ctx.arc(170, 121, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
      ctx.beginPath();
      ctx.arc(66, 152, 14, 0, Math.PI * 2);
      ctx.arc(190, 152, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(112, 178);
      ctx.quadraticCurveTo(128, 166, 144, 178);
      ctx.stroke();
    }

    return c;
  };
})(window);
