/**
 * @file entities.js
 * @description 壓力爆破 FPS — 敵方角色設定檔、小弟/親友團召喚與彈幕系統
 * 📌 功能意圖：定義三種經典壓力來源（慣老闆、惡同事、傲嬌女友）之血量、抵抗台詞、
 *    反擊投射物與階段性召喚小弟／家人機制，並管理戰場上的粒子與飄浮傷害數字。
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  Game.PERSONAS = {
    boss: {
      id: 'boss',
      title: '慣老闆',
      defaultName: '陳總 / 慣老闆',
      maxHp: 1800,
      suitColor: '#1e293b',
      tieColor: '#dc2626',
      attackLabels: ['週五17:59急件!', '共體時艱!', '這很簡單吧?', '明天早上要!', '能者多勞!'],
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
      maxHp: 1500,
      suitColor: '#374151',
      tieColor: '#eab308',
      attackLabels: ['這鍋你背!', '已讀不回!', '我沒收到信!', '功勞是我的!', '你自己弄一下!'],
      hitQuotes: ['干我屁事喔!', '我要去跟主管講!', '你這樣很不合群!', '別推給我!'],
      summonTitle: '🚨 惡同事開群組偷打小報告啦！',
      minions: [
        { name: '摸魚分身', hp: 130, color: '#4b5563', quote: '我去廁所滑手機囉～' },
        { name: '雙面馬屁精', hp: 150, color: '#6b7280', quote: '主管你看他都在偷懶！' },
        { name: '背刺小帳', hp: 140, color: '#1f2937', quote: '這個 Bug 一定是他寫的！' }
      ]
    },
    girlfriend: {
      id: 'girlfriend',
      title: '傲嬌女友',
      defaultName: '情緒勒索女友',
      maxHp: 1650,
      suitColor: '#be185d',
      tieColor: '#f472b6',
      attackLabels: ['隨便你啊!', '我沒生氣!', '你是不是不愛我!', '別人的男友都...', '自己想錯在哪!'],
      hitQuotes: ['你竟然兇我?!', '我要叫我爸來評理!', '哼！分手啦！', '你給我跪算盤!'],
      summonTitle: '🚨 女友哭著打電話找家人親友團助陣啦！',
      minions: [
        { name: '嚴厲岳父', hp: 220, color: '#312e81', quote: '小子！敢欺負我女兒？' },
        { name: '碎念岳母', hp: 180, color: '#831843', quote: '我們家女兒這麼乖...' },
        { name: '閨蜜軍團', hp: 140, color: '#701a75', quote: '姊妹們幫她出氣！' }
      ]
    }
  };

  /**
   * 產生預繪的卡通替代頭像（當使用者尚未上傳照片時使用）
   */
  Game.createPresetFaceCanvas = function (personaId) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');

    // 背景皮膚
    ctx.fillStyle = personaId === 'girlfriend' ? '#ffe4e6' : '#fde68a';
    ctx.beginPath();
    ctx.arc(128, 134, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    if (personaId === 'boss') {
      // 地中海禿頭兩側頭髮
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(46, 108, 26, 0, Math.PI * 2);
      ctx.arc(210, 108, 26, 0, Math.PI * 2);
      ctx.fill();
      // 粗黑框眼鏡 + 兇眉毛
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 7;
      ctx.strokeRect(66, 98, 48, 34);
      ctx.strokeRect(142, 98, 48, 34);
      ctx.beginPath();
      ctx.moveTo(114, 112);
      ctx.lineTo(142, 112);
      ctx.stroke();
      // 怒眉
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(64, 84);
      ctx.lineTo(112, 96);
      ctx.moveTo(192, 84);
      ctx.lineTo(144, 96);
      ctx.stroke();
      // 歪嘴咆哮
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(128, 178, 32, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (personaId === 'colleague') {
      // 中分油頭
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(128, 86, 88, Math.PI, 0);
      ctx.fill();
      // 賊眼 + 奸笑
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
      // 雙馬尾/長髮
      ctx.fillStyle = '#4a044e';
      ctx.beginPath();
      ctx.arc(128, 92, 96, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(26, 92, 34, 110);
      ctx.fillRect(196, 92, 34, 110);
      // 大眼睫毛 + 傲嬌嘴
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
      // 腮紅
      ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
      ctx.beginPath();
      ctx.arc(66, 152, 14, 0, Math.PI * 2);
      ctx.arc(190, 152, 14, 0, Math.PI * 2);
      ctx.fill();
      // 嘟嘴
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
