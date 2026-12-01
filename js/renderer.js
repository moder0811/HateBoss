/**
 * @file renderer.js
 * @description 壓力爆破 FPS — 街機透視戰場、勇者鬥惡龍魔法特效、漫畫擬聲詞與隻狼彈反渲染引擎
 * 📌 功能意圖：支援桌面與手機螢幕比例自適應縮放，渲染 2.5D 透視戰場、漫畫爆炸對白框、
 *    四系元素魔法彈幕（含黃金彈反提示圈）、隻狼太刀彈反弧光與第一人稱武器視角。
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.bgImage = new Image();
      this.bgLoaded = false;
      this.bgImage.onload = () => {
        this.bgLoaded = true;
      };
      this.bgImage.src = 'assets/bg_battlefield.jpg';

      this.bossSprites = {};
      const spriteMap = {
        boss: 'assets/boss_mecha_body.png',
        ceo: 'assets/boss_ceo_body.png',
        hr: 'assets/boss_hr_body.png',
        colleague: 'assets/boss_colleague_body.png',
        girlfriend: 'assets/boss_girlfriend_body.png'
      };
      for (const [id, src] of Object.entries(spriteMap)) {
        const img = new Image();
        const entry = { img, loaded: false };
        img.onload = () => {
          entry.loaded = true;
        };
        img.src = src;
        this.bossSprites[id] = entry;
      }

      // 5 位頭目各自專屬小弟立繪
      this.minionSprites = {};
      const minionMap = {
        boss: 'assets/minion_boss.png',
        ceo: 'assets/minion_ceo.png',
        hr: 'assets/minion_hr.png',
        colleague: 'assets/minion_colleague.png',
        girlfriend: 'assets/minion_girlfriend.png'
      };
      for (const [id, src] of Object.entries(minionMap)) {
        const img = new Image();
        const entry = { img, loaded: false };
        img.onload = () => {
          entry.loaded = true;
        };
        img.src = src;
        this.minionSprites[id] = entry;
      }

      // 戰場飄浮火星與硝煙灰燼
      this.embers = Array.from({ length: 34 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 1.2 + Math.random() * 2.4,
        vx: (Math.random() - 0.35) * 0.04,
        vy: -0.03 - Math.random() * 0.05,
        alpha: 0.35 + Math.random() * 0.5
      }));
    }

    render(state) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      // 手機與桌面自適應縮放係數
      const uiScale = Math.max(0.58, Math.min(1.1, Math.min(w / 780, h / 560)));
      state.uiScale = uiScale;

      ctx.save();

      if (state.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * state.shake * 1.8, (Math.random() - 0.5) * state.shake * 1.8);
      }

      // 1. 透視戰場背景
      this._drawArena(ctx, w, h, state);

      // 2. Boss 背後漫畫壓迫感擬聲詞 (ゴゴゴゴ)
      if (state.boss && state.boss.hp > 0) {
        this._drawBossAuraText(ctx, state.boss, uiScale);
        this._drawBoss(ctx, state.boss, state, uiScale);
      }

      // 3. 小弟 / 親友團 & 逃跑補給無人機 & 妮姬紅圈弱點
      for (const m of state.minions) {
        this._drawMinion(ctx, m, uiScale, state);
      }
      for (const d of state.lootDrones) {
        this._drawLootDrone(ctx, d, uiScale);
      }
      if (state.redCircles && state.redCircles.length > 0) {
        this._drawRedCircles(ctx, state.redCircles, state.redCircleTimer, uiScale);
      }

      // 4. 勇者鬥惡龍風格元素魔法彈幕 + 齊射追蹤飛彈
      for (const ep of state.enemyProjectiles) {
        this._drawMagicProjectile(ctx, ep, uiScale);
      }
      if (state.missiles) {
        for (const ms of state.missiles) {
          this._drawBossMissile(ctx, ms, uiScale);
        }
      }

      // 5. 被隻狼彈反回去的強化魔法球
      for (const rp of state.reflectedProjectiles) {
        this._drawReflectedProjectile(ctx, rp, uiScale);
      }

      // 6. 我方手榴彈 / 火箭彈 / 光束
      for (const proj of state.playerProjectiles) {
        this._drawPlayerProjectile(ctx, proj);
      }
      for (const beam of state.beams) {
        this._drawBeam(ctx, beam);
      }

      // 7. 爆炸粒子
      for (const p of state.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 8. 漫畫風擬聲詞特效 (DEFLECT! / ドゴォォン!)
      for (const ms of state.mangaSfx) {
        this._drawMangaSfx(ctx, ms);
      }

      // 9. 飄浮傷害數字
      for (const ft of state.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = `900 ${Math.round((ft.isCrit ? 26 : 19) * Math.max(0.85, uiScale))}px "Microsoft JhengHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 10. 玩家受擊閃紅 / 隻狼彈反揮砍弧光
      if (state.playerHurtFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${state.playerHurtFlash * 0.42})`;
        ctx.fillRect(-30, -30, w + 60, h + 60);
      }
      if (state.parryFlashTimer > 0) {
        this._drawParrySlash(ctx, w, h, state.parryFlashTimer, state.parrySuccessFlash);
      }

      // 11. 妮姬風格前景戰術掩體 + 戰術雷射瞄準線 + 第一人稱武器視角（放手自動蹲回掩體）
      if (!state.inCover) {
        this._drawAimingLaser(ctx, w, h, state);
      }
      this._drawFirstPersonWeapon(ctx, w, h, state, uiScale);
      this._drawTacticalCover(ctx, w, h, state, uiScale);

      // 12. 決戰時刻風格：依武器形狀客製化準心（永遠顯示不消失）
      this._drawCrosshair(ctx, state);

      ctx.restore();
    }

    _drawArena(ctx, w, h, state) {
      // 1. 末日廢墟戰場實景背景圖 (支援視差閃避偏移)
      if (this.bgLoaded) {
        const pad = 60;
        const targetW = w + pad * 2;
        const targetH = h + pad * 2;
        const imgRatio = this.bgImage.width / this.bgImage.height;
        const viewRatio = targetW / targetH;
        let drawW, drawH;
        if (viewRatio > imgRatio) {
          drawW = targetW;
          drawH = targetW / imgRatio;
        } else {
          drawH = targetH;
          drawW = targetH * imgRatio;
        }
        const px = (w - drawW) * 0.5 + state.dodgeOffset * -0.22;
        const py = (h - drawH) * 0.5;
        ctx.drawImage(this.bgImage, px, py, drawW, drawH);

        // 暖色戰術壓暗遮罩，確保前景人物、魔法彈幕與血條對比銳利
        const vignette = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        vignette.addColorStop(0, 'rgba(20, 16, 12, 0.14)');
        vignette.addColorStop(1, 'rgba(12, 10, 8, 0.62)');
        ctx.fillStyle = vignette;
        ctx.fillRect(-30, -30, w + 60, h + 60);
      } else {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, '#2c1e16');
        bgGrad.addColorStop(0.55, '#422c1e');
        bgGrad.addColorStop(1, '#141210');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(-30, -30, w + 60, h + 60);
      }

      // 2. 戰場飄浮火星與硝煙粒子
      for (const e of this.embers) {
        e.x = (e.x + e.vx * 0.016 + 1) % 1;
        e.y = (e.y + e.vy * 0.016 + 1) % 1;
        ctx.fillStyle = `rgba(251, 191, 36, ${e.alpha})`;
        ctx.beginPath();
        ctx.arc(e.x * w, e.y * h, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. 槍口開火暖光照明
      if (state.muzzleFlash > 0) {
        ctx.fillStyle = `rgba(251, 191, 36, ${state.muzzleFlash * 0.18})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    /**
     * 繪製勝利女神：妮姬標誌性的前景混凝土戰術掩體（含警戒黃黑條紋與彈痕）
     */
    _drawTacticalCover(ctx, w, h, state, scale) {
      const coverH = Math.max(36, 54 * scale);
      const y = h - coverH;
      const shift = state.dodgeOffset * 0.35;

      ctx.save();
      ctx.translate(shift, 0);

      // 掩體本體 (深水泥塊)
      const grad = ctx.createLinearGradient(0, y, 0, h + 20);
      grad.addColorStop(0, '#3f3f46');
      grad.addColorStop(0.25, '#27272a');
      grad.addColorStop(1, '#09090b');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(-80, h + 20);
      ctx.lineTo(-80, y + 10);
      ctx.lineTo(w * 0.28, y);
      ctx.lineTo(w * 0.42, y + 14);
      ctx.lineTo(w * 0.58, y + 14);
      ctx.lineTo(w * 0.72, y);
      ctx.lineTo(w + 80, y + 10);
      ctx.lineTo(w + 80, h + 20);
      ctx.closePath();
      ctx.fill();

      // 掩體頂部高光邊線
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 左側警戒黃黑條紋飾板
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(w * 0.08, y + 14, 70 * scale, 6);
      ctx.fillStyle = '#18181b';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(w * 0.08 + i * 16 * scale, y + 14, 7 * scale, 6);
      }

      ctx.restore();
    }

    _drawBossAuraText(ctx, boss, scale) {
      const t = performance.now() * 0.004;
      ctx.save();
      ctx.translate(boss.x - 105 * scale, boss.y - 70 * scale + Math.sin(t) * 6);
      ctx.rotate(-0.22);
      ctx.font = `900 ${Math.round(24 * scale)}px "Microsoft JhengHei", sans-serif`;
      ctx.fillStyle = '#a855f7';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 5;
      ctx.strokeText(boss.persona.mangaAura, 0, 0);
      ctx.fillText(boss.persona.mangaAura, 0, 0);
      ctx.restore();
    }

    _drawBoss(ctx, boss, state, scale) {
      const x = boss.x + state.dodgeOffset * -0.35;
      const y = boss.y;
      const hpRatio = Math.max(0, boss.hp / boss.maxHp);
      const phase = boss.phase || 1;
      const t = performance.now() * 0.004;
      const hitJitterX = boss.hitFlash > 0 ? (Math.random() - 0.5) * 14 : 0;
      const hitJitterY = boss.hitFlash > 0 ? (Math.random() - 0.5) * 10 : 0;

      ctx.save();
      ctx.translate(x + hitJitterX, y + hitJitterY);
      ctx.scale(scale, scale);

      if (hpRatio <= 0) {
        ctx.rotate(0.28);
        ctx.translate(0, 45);
      } else if (boss.staggerTimer > 0) {
        ctx.rotate(Math.sin(performance.now() * 0.025) * 0.12);
      }

      // 腳下戰術光環 / 陰影
      ctx.fillStyle = phase === 3 ? 'rgba(225, 29, 72, 0.35)' : phase === 2 ? 'rgba(245, 158, 11, 0.28)' : 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 146, phase >= 2 ? 96 : 76, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // 二階/三階變身背後靈氣與魔翼/機甲肩翼
      if (phase >= 2 && hpRatio > 0) {
        this._drawBossTransformationAura(ctx, boss, phase, t);
      }

      const spriteEntry = this.bossSprites[boss.persona.id] || this.bossSprites.boss;
      if (spriteEntry && spriteEntry.loaded) {
        // 使用該頭目專屬去背高清立繪＋動態呼吸縮放（依原始比例渲染不變形）
        const breathe = 1 + Math.sin(t * 1.4) * 0.018;
        const sprH = 290;
        const sprW = sprH * (spriteEntry.img.width / spriteEntry.img.height);
        ctx.save();
        ctx.scale(breathe, 2 - breathe * 0.99);
        ctx.drawImage(spriteEntry.img, -sprW / 2, -56, sprW, sprH);
        ctx.restore();
      } else {
        // 備援向量關節骨架
        const armSwing = Math.sin(t * 1.4) * 0.12;
        this._drawBossArms(ctx, boss, phase, armSwing);

        // 立體修身西裝 / 魔王戰袍 (含漸層光影與翻領)
        const bodyGrad = ctx.createLinearGradient(-64, 15, 64, 145);
        bodyGrad.addColorStop(0, phase === 3 ? '#4c0519' : boss.persona.coatColor);
        bodyGrad.addColorStop(0.55, phase === 3 ? '#1c1917' : '#0f172a');
        bodyGrad.addColorStop(1, '#09090b');

        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(-66, 28);
        ctx.quadraticCurveTo(-74, 20, -42, 16);
        ctx.lineTo(42, 16);
        ctx.quadraticCurveTo(74, 20, 66, 28);
        ctx.lineTo(54, 134);
        ctx.quadraticCurveTo(0, 144, -54, 134);
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = phase >= 2 ? '#f59e0b' : 'rgba(255,255,255,0.22)';
        ctx.stroke();

        // 二階/三階肩甲與披風下擺
        if (phase >= 2) {
          ctx.fillStyle = phase === 3 ? '#e11d48' : '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(-76, 18);
          ctx.lineTo(-42, 14);
          ctx.lineTo(-56, 36);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(76, 18);
          ctx.lineTo(42, 14);
          ctx.lineTo(56, 36);
          ctx.closePath();
          ctx.fill();
        }

        // 襯衫 V 領 + 翻領陰影 + 領帶/裝飾
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(-22, 16);
        ctx.lineTo(22, 16);
        ctx.lineTo(0, 74);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = boss.persona.accentColor;
        ctx.beginPath();
        ctx.moveTo(-7, 22);
        ctx.lineTo(7, 22);
        ctx.lineTo(11, 88);
        ctx.lineTo(0, 106);
        ctx.lineTo(-11, 88);
        ctx.closePath();
        ctx.fill();

        // 金屬腰帶扣
        ctx.fillStyle = '#52525b';
        ctx.fillRect(-48, 108, 96, 8);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-10, 106, 20, 12);
      }

      // 頭部照片圓框
      const headY = -44;
      const headR = boss.headRadius;

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      if (boss.faceImage) {
        ctx.drawImage(boss.faceImage, -headR, headY - headR, headR * 2, headR * 2);
      }

      if (hpRatio < 0.75) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.beginPath();
        ctx.arc(-28, headY + 18, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hpRatio < 0.5) {
        ctx.fillStyle = 'rgba(30, 27, 75, 0.48)';
        ctx.beginPath();
        ctx.ellipse(-24, headY - 8, 18, 12, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.beginPath();
        ctx.arc(24, headY + 26, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hpRatio < 0.25) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.fillRect(-headR, headY - headR, headR * 2, headR * 2);
      }
      if (boss.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${boss.hitFlash * 0.65})`;
        ctx.fillRect(-headR, headY - headR, headR * 2, headR * 2);
      }
      ctx.restore();

      ctx.lineWidth = phase === 3 ? 5 : 4;
      ctx.strokeStyle = boss.staggerTimer > 0 ? '#facc15' : boss.hitFlash > 0 ? '#ef4444' : phase === 3 ? '#e11d48' : phase === 2 ? '#f59e0b' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.stroke();

      if (hpRatio < 0.72) this._drawBandAid(ctx, 26, headY + 12, -0.45);
      if (hpRatio < 0.4) this._drawBandAid(ctx, -28, headY - 26, 0.5);

      if (hpRatio < 0.35 || boss.staggerTimer > 0) {
        const st = performance.now() * 0.008;
        for (let i = 0; i < 3; i++) {
          const ang = st + (i * Math.PI * 2) / 3;
          ctx.font = '20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⭐', Math.cos(ang) * 52, headY - headR - 18 + Math.sin(ang) * 10);
        }
      }

      if (boss.speechTimer > 0 && boss.speechText) {
        this._drawMangaShoutBubble(ctx, 56, headY - 72, boss.speechText);
      }

      // 妮姬可破壞左右部位 (Parts)
      if (boss.parts && hpRatio > 0) {
        this._drawBossParts(ctx, boss.parts);
      }

      // 轉階段鎖血護盾 / 隨扈減傷力場
      if (hpRatio > 0 && (boss.invulnTimer > 0 || state.minions.length > 0)) {
        ctx.strokeStyle = boss.invulnTimer > 0 ? 'rgba(250, 204, 21, 0.85)' : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = boss.invulnTimer > 0 ? 4 : 2.5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 12, 118, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '900 11px "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = boss.invulnTimer > 0 ? '#fef08a' : '#7dd3fc';
        ctx.fillText(boss.invulnTimer > 0 ? 'PHASE SHIFT // 無敵變身' : '隨扈減傷 -35%', 0, 140);
      }

      ctx.restore();
    }

    /**
     * 繪製妮姬風格 Boss 可破壞部位（左肩飛彈艙 / 右肩核心）
     */
    _drawBossParts(ctx, parts) {
      for (const part of parts) {
        if (part.hp <= 0) continue;
        ctx.save();
        ctx.translate(part.ox, part.oy);
        ctx.fillStyle = part.hitFlash > 0 ? '#ffffff' : 'rgba(24, 24, 27, 0.85)';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-24, -18, 48, 36, 6);
        ctx.fill();
        ctx.stroke();

        // 部位血條
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-22, -26, 44, 5);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-21, -25, 42 * Math.max(0, part.hp / part.maxHp), 3);

        ctx.font = '900 10px "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(part.short, 0, 4);
        ctx.restore();
      }
    }

    /**
     * 繪製 Boss 齊射攔截飛彈 (可用槍在空中打爆)
     */
    _drawBossMissile(ctx, ms, uiScale) {
      const s = (0.5 + ms.z * 1.1) * uiScale;
      ctx.save();
      ctx.translate(ms.x, ms.y);
      ctx.scale(s, s);
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 10px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('飛彈', 0, -18);
      ctx.restore();
    }

    /**
     * 繪製 Boss 二階/三階變身魔翼與旋轉戰術法陣
     */
    _drawBossTransformationAura(ctx, boss, phase, t) {
      ctx.save();
      // 背後旋轉魔法環
      ctx.save();
      ctx.translate(0, 10);
      ctx.rotate(t * (phase === 3 ? 1.8 : 1.0));
      ctx.strokeStyle = phase === 3 ? 'rgba(225, 29, 72, 0.7)' : 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = phase === 3 ? 4 : 2.5;
      ctx.setLineDash([18, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, phase === 3 ? 128 : 102, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 三階魔王展開巨型能量雙翼
      if (phase === 3) {
        const flap = Math.sin(t * 2.4) * 8;
        ctx.fillStyle = 'rgba(225, 29, 72, 0.85)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(dir * 35, 30);
          ctx.lineTo(dir * 165, -45 + flap);
          ctx.lineTo(dir * 135, 15 + flap * 0.5);
          ctx.lineTo(dir * 155, 55);
          ctx.lineTo(dir * 45, 85);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    /**
     * 繪製立體擺動雙臂與各 Boss 專屬武器道具
     */
    _drawBossArms(ctx, boss, phase, swing) {
      const coat = phase === 3 ? '#4c0519' : boss.persona.coatColor;
      // 左臂
      ctx.save();
      ctx.translate(-62, 28);
      ctx.rotate(0.25 + swing);
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.roundRect(-14, 0, 26, 76, 10);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(-1, 80, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 右臂 + 專屬道具
      ctx.save();
      ctx.translate(62, 28);
      ctx.rotate(-0.35 - swing * 1.4);
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.roundRect(-12, 0, 26, 76, 10);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(1, 80, 12, 0, Math.PI * 2);
      ctx.fill();

      // 依 Boss 類型繪製專屬道具
      const prop = boss.persona.propType;
      ctx.translate(4, 84);
      if (prop === 'goldbag') {
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 14, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('$', 0, 20);
      } else if (prop === 'stamp') {
        ctx.fillStyle = '#e11d48';
        ctx.fillRect(-20, 4, 40, 22);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 12px "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('扣薪', 0, 20);
      } else if (prop === 'megaphone') {
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(28, -14);
        ctx.lineTo(28, 18);
        ctx.lineTo(-6, 8);
        ctx.closePath();
        ctx.fill();
      } else if (prop === 'hammer') {
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.roundRect(-24, -14, 48, 28, 8);
        ctx.fill();
      } else {
        // 慣老闆指揮鞭
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(28, -28, 48, -10);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawMangaShoutBubble(ctx, x, y, text) {
      ctx.save();
      ctx.font = '900 15px "Microsoft JhengHei", sans-serif';
      const tw = ctx.measureText(text).width + 32;
      const bw = Math.max(110, tw);
      const bh = 42;
      ctx.translate(x, y);

      // 鋸齒漫畫爆炸外框
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      const spikes = 12;
      for (let i = 0; i < spikes; i++) {
        const ang = (i / spikes) * Math.PI * 2;
        const rMod = i % 2 === 0 ? 1.15 : 0.88;
        const px = bw * 0.45 + Math.cos(ang) * (bw * 0.56) * rMod;
        const py = Math.sin(ang) * (bh * 0.65) * rMod;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bw * 0.45, 1);
      ctx.restore();
    }

    _drawBandAid(ctx, x, y, angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -6, 32, 12, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawMinion(ctx, m, scale, state) {
      const personaId = state && state.boss ? state.boss.persona.id : 'boss';
      const spr = this.minionSprites[personaId] || this.minionSprites.boss;

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.scale(scale, scale);
      if (m.hitFlash > 0) {
        ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8);
      }

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 74, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      if (spr && spr.loaded) {
        const bob = Math.sin(performance.now() * 0.006 + m.x) * 3;
        const mh = 132;
        const mw = mh * (spr.img.width / spr.img.height);
        ctx.save();
        if (m.hitFlash > 0) {
          ctx.filter = 'brightness(2.2)';
        }
        ctx.drawImage(spr.img, -mw / 2, -52 + bob, mw, mh);
        ctx.restore();
      } else {
        ctx.fillStyle = m.hitFlash > 0 ? '#ffffff' : m.color;
        ctx.beginPath();
        ctx.roundRect(-28, 8, 56, 64, 12);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        ctx.fillStyle = m.hitFlash > 0 ? '#fecaca' : '#fed7aa';
        ctx.beginPath();
        ctx.arc(0, -18, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-30, -64, 60, 7);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-29, -63, 58 * Math.max(0, m.hp / m.maxHp), 5);

      ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.strokeText(m.name, 0, -70);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(m.name, 0, -70);
      ctx.restore();
    }

    /**
     * 繪製勇者鬥惡龍風格元素魔法彈幕 (含黃金彈反時機圈)
     */
    _drawMagicProjectile(ctx, ep, uiScale) {
      const s = (0.45 + ep.z * 1.2) * uiScale;
      const spell = ep.spell;
      const t = performance.now() * 0.01;

      ctx.save();
      ctx.translate(ep.x, ep.y);
      ctx.scale(s, s);

      // 外層光暈
      ctx.shadowColor = spell.glowColor;
      ctx.shadowBlur = 24;

      // 旋轉魔法陣外環
      ctx.save();
      ctx.rotate(t);
      ctx.strokeStyle = spell.midColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 26, Math.PI, Math.PI * 2.4);
      ctx.stroke();
      ctx.restore();

      // 元素核心球體
      const grad = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
      grad.addColorStop(0, spell.coreColor);
      grad.addColorStop(0.55, spell.midColor);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      // 隻狼彈反黃金提示圈 (進入可彈反距離 z >= 0.62)
      if (ep.z >= 0.62) {
        const pulse = 1 + Math.sin(t * 2.5) * 0.14;
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 42 * pulse, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '900 13px "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.strokeText('⚔️ 可彈反!', 0, -46);
        ctx.fillText('⚔️ 可彈反!', 0, -46);
      }

      // 職場詛咒標籤
      ctx.font = '900 13px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000000';
      ctx.strokeText(ep.label, 0, 36);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ep.label, 0, 36);

      ctx.restore();
    }

    _drawReflectedProjectile(ctx, rp, uiScale) {
      const s = (1.15 - rp.progress * 0.55) * uiScale;
      ctx.save();
      ctx.translate(rp.x, rp.y);
      ctx.scale(s, s);
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 28;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    }

    _drawParrySlash(ctx, w, h, timer, isSuccess) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, timer * 4);
      const cx = w * 0.5;
      const cy = h * 0.66;
      ctx.strokeStyle = isSuccess ? '#facc15' : '#38bdf8';
      ctx.shadowColor = isSuccess ? '#facc15' : '#38bdf8';
      ctx.shadowBlur = 28;
      ctx.lineWidth = isSuccess ? 14 : 8;
      ctx.beginPath();
      ctx.arc(cx, cy + 40, Math.min(w, h) * 0.28, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
    }

    _drawMangaSfx(ctx, ms) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (ms.life / ms.maxLife) * 1.4);
      ctx.translate(ms.x, ms.y);
      ctx.rotate(ms.angle);
      const pop = 1 + (1 - ms.life / ms.maxLife) * 0.25;
      ctx.scale(pop, pop);
      ctx.font = `900 ${ms.size}px "Microsoft JhengHei", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#000000';
      ctx.strokeText(ms.text, 0, 0);
      ctx.fillStyle = ms.color;
      ctx.fillText(ms.text, 0, 0);
      ctx.restore();
    }

    _drawPlayerProjectile(ctx, proj) {
      ctx.save();
      ctx.translate(proj.x, proj.y);
      const scale = Math.max(0.35, 1.2 - proj.progress * 0.75);
      ctx.scale(scale, scale);

      if (proj.type === 'rpg' || proj.type === 'nuke') {
        const isNuke = proj.type === 'nuke';
        ctx.fillStyle = isNuke ? '#facc15' : '#94a3b8';
        ctx.beginPath();
        ctx.ellipse(0, 0, isNuke ? 20 : 14, isNuke ? 30 : 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isNuke ? '#e11d48' : '#ef4444';
        ctx.beginPath();
        ctx.arc(0, -14, isNuke ? 16 : 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 24, 12 + Math.random() * 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (proj.type === 'grenade') {
        ctx.rotate(proj.progress * 12);
        ctx.fillStyle = '#3f6212';
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#bef264';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawBeam(ctx, beam) {
      ctx.save();
      ctx.globalAlpha = beam.life / beam.maxLife;
      ctx.strokeStyle = beam.color;
      ctx.shadowColor = beam.color;
      ctx.shadowBlur = 20;
      ctx.lineWidth = beam.width;
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = beam.width * 0.4;
      ctx.stroke();
      ctx.restore();
    }

    _drawFirstPersonWeapon(ctx, w, h, state, uiScale) {
      const weapon = state.currentWeapon;
      const swayX = (state.mouseX - w * 0.5) * 0.04;
      const swayY = (state.mouseY - h * 0.5) * 0.03;
      const bob = Math.sin(performance.now() * 0.005) * 4;
      const recoil = state.weaponRecoil;
      const coverDrop = state.inCover ? 72 * uiScale : 0;

      ctx.save();

      if (weapon.id === 'melee') {
        const leftPunch = state.meleeSide === 0 ? recoil * 2.1 : 0;
        const rightPunch = state.meleeSide === 1 ? recoil * 2.1 : 0;
        this._drawHandFist(ctx, w * 0.25 + swayX, h - 24 + bob + coverDrop - leftPunch, -0.2, false, uiScale);
        this._drawHandFist(ctx, w * 0.75 + swayX, h - 20 + bob + coverDrop - rightPunch, 0.25, true, uiScale);
      } else {
        const baseX = w * 0.72 + swayX + recoil * 0.35;
        const baseY = h - 10 + swayY + bob + coverDrop + recoil * 0.9;
        const aimAngle = Math.atan2(state.mouseY - baseY, state.mouseX - baseX) + Math.PI * 0.5;

        ctx.translate(baseX, baseY);
        ctx.scale(uiScale, uiScale);
        ctx.rotate(aimAngle * 0.35 - recoil * 0.008);

        if (state.muzzleFlash > 0) {
          ctx.fillStyle = weapon.id === 'plasma' || weapon.id === 'railgun' ? '#22d3ee' : '#fde047';
          ctx.beginPath();
          ctx.arc(0, -145, 26 * state.muzzleFlash + Math.random() * 8, 0, Math.PI * 2);
          ctx.fill();
        }

        if (weapon.id === 'rpg' || weapon.id === 'nuke') {
          ctx.fillStyle = weapon.id === 'nuke' ? '#78350f' : '#3f6212';
          ctx.fillRect(-24, -140, 48, 175);
          ctx.fillStyle = weapon.id === 'nuke' ? '#facc15' : '#ef4444';
          ctx.beginPath();
          ctx.arc(0, -145, 18, Math.PI, 0);
          ctx.fill();
        } else if (weapon.id === 'minigun') {
          ctx.fillStyle = '#18181b';
          ctx.fillRect(-22, -145, 44, 165);
          ctx.fillStyle = '#f59e0b';
          for (let b = -14; b <= 14; b += 14) {
            ctx.fillRect(b - 3, -155, 6, 130);
          }
        } else if (weapon.id === 'plasma' || weapon.id === 'railgun') {
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = weapon.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(-18, -135, 36, 160, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = weapon.color;
          ctx.fillRect(-4, -125, 8, 95);
        } else if (weapon.id === 'grenade') {
          ctx.fillStyle = '#3f6212';
          ctx.beginPath();
          ctx.arc(0, -78, 30, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#bef264';
          ctx.lineWidth = 3;
          ctx.stroke();
        } else {
          const barrelW = weapon.id === 'pistol' ? 20 : weapon.id === 'shotgun' ? 28 : 24;
          const barrelH = weapon.id === 'pistol' ? 110 : 150;
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-barrelW / 2, -barrelH, barrelW, barrelH + 18);
          ctx.fillStyle = '#475569';
          ctx.fillRect(-barrelW / 2 + 4, -barrelH + 10, barrelW - 8, barrelH - 28);
        }

        ctx.fillStyle = '#fde68a';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-20, -22, 40, 58, 12);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawHandFist(ctx, x, y, angle, hasSlipper, scale) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.rotate(angle);
      if (hasSlipper) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(-30, -132, 60, 108, 22);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(-26, -92, 52, 20);
      }
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-32, -40, 64, 82, 20);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    /**
     * 繪製妮姬紅圈弱點打斷目標 (Red Interception Circles)
     */
    _drawRedCircles(ctx, circles, timer, scale) {
      const timeRatio = Math.max(0, Math.min(1, timer / 4.2));
      for (const rc of circles) {
        ctx.save();
        ctx.translate(rc.x, rc.y);
        ctx.scale(scale, scale);

        // 外層倒數縮小警戒圈
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, rc.radius + timeRatio * 22, 0, Math.PI * 2);
        ctx.stroke();

        // 紅圈核心靶心
        ctx.fillStyle = 'rgba(225, 29, 72, 0.35)';
        ctx.beginPath();
        ctx.arc(0, 0, rc.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.font = '900 12px "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('打斷!', 0, 4);
        ctx.restore();
      }
    }

    /**
     * 繪製逃跑型補給無人機 (射爆可獲得外掛套件)
     */
    _drawLootDrone(ctx, d, scale) {
      const t = performance.now() * 0.03;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(scale, scale);
      if (d.hitFlash > 0) {
        ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6);
      }

      // 雙旋翼高速旋轉模糊盤
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = 3;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(dir * 32, -16, 16 + Math.sin(t) * 4, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 軍用無人機機身
      ctx.fillStyle = d.hitFlash > 0 ? '#ffffff' : '#27272a';
      ctx.strokeStyle = d.loot.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-30, -14, 60, 16, 6);
      ctx.fill();
      ctx.stroke();

      // 懸掛外掛套件補給箱
      ctx.fillStyle = d.loot.color;
      ctx.beginPath();
      ctx.roundRect(-18, 4, 36, 26, 4);
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 血條與套件標籤
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-26, -32, 52, 6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-25, -31, 50 * Math.max(0, d.hp / d.maxHp), 4);

      ctx.font = '900 11px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000000';
      ctx.strokeText(`🎯 ${d.loot.short}`, 0, -38);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`🎯 ${d.loot.short}`, 0, -38);
      ctx.restore();
    }

    /**
     * 繪製高對比雙層發光戰術瞄準線（白芯＋翡翠綠/猩紅光暈，絕不與暖色背景融在一起）
     */
    _drawAimingLaser(ctx, w, h, state) {
      if (state.currentWeapon.id === 'melee') return;
      const hasOptic = state.attachments && state.attachments.optic;
      const muzzleX = w * 0.72 + (state.mouseX - w * 0.5) * 0.04;
      const muzzleY = h - 75 + state.weaponRecoil * 0.4;
      const outerColor = hasOptic ? '#ff1e56' : '#22c55e';

      ctx.save();
      // 外層強光暈
      ctx.strokeStyle = outerColor;
      ctx.shadowColor = outerColor;
      ctx.shadowBlur = hasOptic ? 14 : 10;
      ctx.globalAlpha = hasOptic ? 0.9 : 0.75;
      ctx.lineWidth = hasOptic ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(muzzleX, muzzleY);
      ctx.lineTo(state.mouseX, state.mouseY);
      ctx.stroke();

      // 內層純白高對比核心線
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = hasOptic ? 1.8 : 1.2;
      ctx.setLineDash(hasOptic ? [] : [10, 6]);
      ctx.beginPath();
      ctx.moveTo(muzzleX, muzzleY);
      ctx.lineTo(state.mouseX, state.mouseY);
      ctx.stroke();

      // 目標高亮度雷射落點
      ctx.setLineDash([]);
      ctx.fillStyle = outerColor;
      ctx.beginPath();
      ctx.arc(state.mouseX, state.mouseY, hasOptic ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(state.mouseX, state.mouseY, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawCrosshair(ctx, state) {
      const x = state.mouseX;
      const y = state.mouseY;
      const wid = state.currentWeapon.id;
      const spread = 12 + state.weaponRecoil * 0.48;
      const color = state.attachments && state.attachments.optic ? '#ef4444' : '#f59e0b';

      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 2.2;

      if (wid === 'melee') {
        // 近戰雙手：圓形拳擊衝擊圈
        ctx.strokeStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, 0, 16 + state.weaponRecoil * 0.3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (wid === 'pistol') {
        // 手槍：COD 經典三向 T 字精準準心
        ctx.beginPath();
        ctx.moveTo(-spread - 8, 0); ctx.lineTo(-spread + 3, 0);
        ctx.moveTo(spread - 3, 0); ctx.lineTo(spread + 8, 0);
        ctx.moveTo(0, spread - 3); ctx.lineTo(0, spread + 8);
        ctx.stroke();
      } else if (wid === 'shotgun') {
        // 霰彈槍：COD 標誌性大圓形擴散鋼珠環 + 四向刻度
        const r = 28 + state.weaponRecoil * 0.4;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-r - 6, 0); ctx.lineTo(-r + 4, 0);
        ctx.moveTo(r - 4, 0); ctx.lineTo(r + 6, 0);
        ctx.moveTo(0, -r - 6); ctx.lineTo(0, -r + 4);
        ctx.moveTo(0, r - 4); ctx.lineTo(0, r + 6);
        ctx.stroke();
      } else if (wid === 'rpg' || wid === 'grenade' || wid === 'nuke') {
        // 火箭筒 / 手榴彈：COD 發射器密位測距十字 + 括號框
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(-24, -14); ctx.lineTo(-24, 14);
        ctx.moveTo(24, -14); ctx.lineTo(24, 14);
        ctx.moveTo(-16, 0); ctx.lineTo(16, 0);
        ctx.moveTo(0, -16); ctx.lineTo(0, 22);
        ctx.moveTo(-8, 10); ctx.lineTo(8, 10);
        ctx.moveTo(-5, 18); ctx.lineTo(5, 18);
        ctx.stroke();
      } else if (wid === 'plasma') {
        // 電漿未來武器：雙側科技 V 型翼準心
        ctx.strokeStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(-14, -10); ctx.lineTo(-22, 0); ctx.lineTo(-14, 10);
        ctx.moveTo(14, -10); ctx.lineTo(22, 0); ctx.lineTo(14, 10);
        ctx.stroke();
      } else if (wid === 'railgun') {
        // 軌道電磁砲：長距狙擊鏡細線＋密位點
        ctx.strokeStyle = '#a855f7';
        ctx.beginPath();
        ctx.moveTo(-36, 0); ctx.lineTo(-6, 0);
        ctx.moveTo(6, 0); ctx.lineTo(36, 0);
        ctx.moveTo(0, -36); ctx.lineTo(0, -6);
        ctx.moveTo(0, 6); ctx.lineTo(0, 36);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // 衝鋒槍 (SMG) / 突擊步槍 (Rifle)：COD 動態四向十字
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(-spread - 9, 0); ctx.lineTo(-spread + 2, 0);
        ctx.moveTo(spread - 2, 0); ctx.lineTo(spread + 9, 0);
        ctx.moveTo(0, -spread - 9); ctx.lineTo(0, -spread + 2);
        ctx.moveTo(0, spread - 2); ctx.lineTo(0, spread + 9);
        ctx.stroke();
      }

      // 中心雷射準點
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();

      // 妮姬重武器蓄力進度弧條 (按住蓄力 0% -> 100% 放開轟爆)
      if (state.charging && state.currentWeapon.chargeable) {
        const pct = Math.round(state.chargeRatio * 100);
        ctx.strokeStyle = pct >= 100 ? '#facc15' : '#f97316';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, 38, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * state.chargeRatio);
        ctx.stroke();

        ctx.font = '900 12px "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pct >= 100 ? '#fef08a' : '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        const lbl = pct >= 100 ? '🔥 100% FULL!' : `${pct}%`;
        ctx.strokeText(lbl, 0, 54);
        ctx.fillText(lbl, 0, 54);
      }

      if (state.hitMarkerTimer > 0) {
        ctx.strokeStyle = state.hitMarkerCrit ? '#facc15' : '#ef4444';
        ctx.lineWidth = state.hitMarkerCrit ? 4 : 2.5;
        ctx.beginPath();
        ctx.moveTo(-16, -16); ctx.lineTo(-6, -6);
        ctx.moveTo(16, -16); ctx.lineTo(6, -6);
        ctx.moveTo(-16, 16); ctx.lineTo(-6, 6);
        ctx.moveTo(16, 16); ctx.lineTo(6, 6);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  Game.Renderer = Renderer;
})(window);
