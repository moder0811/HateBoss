/**
 * @file entities.js
 * @description 壓力爆破 FPS — 敵方角色、勇者鬥惡龍元素魔法分類與漫畫擬聲詞系統
 * 📌 功能意圖：定義三種壓力來源之職場/生活名言、漫畫擬聲詞，以及四系炫麗魔法彈幕
 *    （炎爆、雷擊、冰封、暗黑詛咒），支援武器擊落或隻狼式精準彈反回擊。
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  /**
   * 勇者鬥惡龍風格四大元素魔法彈幕分類
   */
  Game.MAGIC_SPELLS = [
    {
      id: 'fire',
      dqName: 'メラゾーマ・炎爆彈',
      coreColor: '#fef08a',
      midColor: '#f97316',
      glowColor: '#ef4444',
      damage: 14,
      speed: 0.46,
      sfxText: 'ゴォォォ!!'
    },
    {
      id: 'thunder',
      dqName: 'ギガデイン・雷擊球',
      coreColor: '#ffffff',
      midColor: '#38bdf8',
      glowColor: '#facc15',
      damage: 16,
      speed: 0.54,
      sfxText: 'バリバリ!!'
    },
    {
      id: 'ice',
      dqName: 'マヒャド・極凍彈',
      coreColor: '#f0f9ff',
      midColor: '#22d3ee',
      glowColor: '#0284c7',
      damage: 12,
      speed: 0.43,
      sfxText: 'キィィン!!'
    },
    {
      id: 'dark',
      dqName: 'ザラキ・暗黑咒彈',
      coreColor: '#fae8ff',
      midColor: '#a855f7',
      glowColor: '#4c1d95',
      damage: 18,
      speed: 0.48,
      sfxText: 'ズズズズ...'
    }
  ];

  Game.PERSONAS = {
    boss: {
      id: 'boss',
      title: '慣老闆',
      defaultName: '陳總 / 慣老闆',
      maxHp: 2200,
      suitColor: '#1e293b',
      tieColor: '#dc2626',
      mangaAura: 'ゴゴゴゴ...',
      attackLabels: ['週五17:59急件!', '共體時艱!', '能者多勞!', '明天早上要!', '這很簡單吧?'],
      hitQuotes: ['你敢反抗?!', '年終不想要了?!', '這算哪門子態度!', '我要扣你績效!'],
      summonTitle: '🚨 老闆烙人啦！召喚狗腿小弟護駕！',
      minions: [
        { name: '狗腿特助', hp: 160, color: '#334155', quote: '老闆說的都對！' },
        { name: '爆肝實習生', hp: 120, color: '#475569', quote: '我免費加班我驕傲！' },
        { name: 'HR 守門員', hp: 180, color: '#0f172a', quote: '請簽自願離職書！' }
      ]
    },
    colleague: {
      id: 'colleague',
      title: '惡同事',
      defaultName: '甩鍋王 / 惡同事',
      maxHp: 1850,
      suitColor: '#374151',
      tieColor: '#eab308',
      mangaAura: 'ドドドド...',
      attackLabels: ['這鍋你背!', '已讀不回!', '我沒收到信!', '功勞是我的!', '你自己弄!'],
      hitQuotes: ['干我屁事喔!', '我要去跟主管講!', '你很不合群!', '別推給我!'],
      summonTitle: '🚨 惡同事開群組偷打小報告啦！',
      minions: [
        { name: '摸魚分身', hp: 130, color: '#4b5563', quote: '我去廁所滑手機囉～' },
        { name: '雙面馬屁精', hp: 150, color: '#6b7280', quote: '主管你看他都在偷懶！' },
        { name: '背刺小帳', hp: 140, color: '#1f2937', quote: '這個 Bug 是他寫的！' }
      ]
    },
    girlfriend: {
      id: 'girlfriend',
      title: '傲嬌女友',
      defaultName: '情緒勒索女友',
      maxHp: 1950,
      suitColor: '#be185d',
      tieColor: '#f472b6',
      mangaAura: 'ザワザワ...',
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

    if (personaId === 'boss') {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(46, 108, 26, 0, Math.PI * 2);
      ctx.arc(210, 108, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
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
