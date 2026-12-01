/**
 * @file renderer.js
 * @description 壓力爆破 FPS — 2.5D 戰場與第一人稱武器視角渲染引擎
 * 📌 功能意圖：繪製帶有透視感的辦公室/街頭戰場、主目標照片貼圖與動態受傷表情變化
 *    （瘀青、OK繃、煙燻黑臉、暈眩星星）、小弟親友團、3D 縮放飛來彈幕、以及第一人稱雙手/持槍視角。
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
    }

    render(state) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      ctx.save();

      // 螢幕震動偏移 (Screen Shake)
      if (state.shake > 0.2) {
        const sx = (Math.random() - 0.5) * state.shake * 1.8;
        const sy = (Math.random() - 0.5) * state.shake * 1.8;
        ctx.translate(sx, sy);
      }

      // 1. 背景透視戰場
      this._drawArena(ctx, w, h, state);

      // 2. 繪製主敵人 (Boss / 惡同事 / 女友)
      if (state.boss) {
        this._drawBoss(ctx, state.boss, state);
      }

      // 3. 繪製召喚出來的小弟 / 家人團
      for (const m of state.minions) {
        this._drawMinion(ctx, m);
      }

      // 4. 繪製敵人射過來的彈幕 (可被我方擊落)
      for (const ep of state.enemyProjectiles) {
        this._drawEnemyProjectile(ctx, ep);
      }

      // 5. 繪製我方投擲物 / 火箭彈 / 光束
      for (const proj of state.playerProjectiles) {
        this._drawPlayerProjectile(ctx, proj);
      }
      for (const beam of state.beams) {
        this._drawBeam(ctx, beam);
      }

      // 6. 繪製爆炸波與粒子特效
      for (const p of state.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. 繪製飄浮傷害數字
      for (const ft of state.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.font = `900 ${ft.isCrit ? 28 : 20}px "Microsoft JhengHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 8. 玩家受擊紅光閃爍 / 舉盾防護罩
      if (state.playerHurtFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${state.playerHurtFlash * 0.42})`;
        ctx.fillRect(-30, -30, w + 60, h + 60);
      }
      if (state.shieldActive) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        ctx.lineWidth = 10;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.fillRect(0, 0, w, h);
      }

      // 9. 第一人稱武器與雙手視角 (Viewmodel)
      this._drawFirstPersonWeapon(ctx, w, h, state);

      // 10. Hit-Marker 準星與十字準心
      this._drawCrosshair(ctx, state);

      ctx.restore();
    }

    _drawArena(ctx, w, h, state) {
      // 天花板與牆面漸層
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-30, -30, w + 60, h + 60);

      // 辦公室 / 競技場透視格線
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 2;
      const horizonY = h * 0.54;

      // 牆面落地窗框
      for (let i = 1; i < 6; i++) {
        const wx = (w / 6) * i;
        ctx.beginPath();
        ctx.moveTo(wx, 0);
        ctx.lineTo(wx, horizonY);
        ctx.stroke();
      }

      // 地板透視漸層
      const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      floorGrad.addColorStop(0, '#1e293b');
      floorGrad.addColorStop(1, '#020617');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(-30, horizonY, w + 60, h - horizonY + 30);

      // 地板透視線
      const centerX = w * 0.5 + state.dodgeOffset * -0.4;
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(centerX + i * 70, horizonY);
        ctx.lineTo(centerX + i * 260, h + 30);
        ctx.stroke();
      }
      for (let r = 0; r < 5; r++) {
        const y = horizonY + Math.pow(r / 4, 1.7) * (h - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // 槍口閃光照明環境
      if (state.muzzleFlash > 0) {
        ctx.fillStyle = `rgba(253, 224, 71, ${state.muzzleFlash * 0.14})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    _drawBoss(ctx, boss, state) {
      const x = boss.x + state.dodgeOffset * -0.35;
      const y = boss.y;
      const hpRatio = Math.max(0, boss.hp / boss.maxHp);
      const hitJitterX = boss.hitFlash > 0 ? (Math.random() - 0.5) * 14 : 0;
      const hitJitterY = boss.hitFlash > 0 ? (Math.random() - 0.5) * 10 : 0;

      ctx.save();
      ctx.translate(x + hitJitterX, y + hitJitterY);
      if (hpRatio <= 0) {
        ctx.rotate(0.28);
        ctx.translate(0, 45);
      }

      // 腳下陰影
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 145, 76, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // 身體西裝 / 服裝
      ctx.fillStyle = boss.persona.suitColor;
      ctx.beginPath();
      ctx.roundRect(-62, 18, 124, 122, 22);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      // 白襯衫領口 + 領帶/蝴蝶結
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-24, 18);
      ctx.lineTo(24, 18);
      ctx.lineTo(0, 72);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = boss.persona.tieColor;
      ctx.beginPath();
      ctx.moveTo(-8, 26);
      ctx.lineTo(8, 26);
      ctx.lineTo(12, 95);
      ctx.lineTo(0, 112);
      ctx.lineTo(-12, 95);
      ctx.closePath();
      ctx.fill();

      // 頭部照片圓形裁切區域 (爆頭判定區)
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

      // 受傷階段視覺變化 (根據血量疊加漫畫風特效)
      if (hpRatio < 0.75) {
        // 階段 1：臉頰紅腫與擦傷
        ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
        ctx.beginPath();
        ctx.arc(-28, headY + 18, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hpRatio < 0.5) {
        // 階段 2：左眼黑眼圈 + 煙燻黑灰
        ctx.fillStyle = 'rgba(30, 27, 75, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-24, headY - 8, 18, 12, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.beginPath();
        ctx.arc(24, headY + 26, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hpRatio < 0.25) {
        // 階段 3：全身狼狽煙燻 + 額頭腫包
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.fillRect(-headR, headY - headR, headR * 2, headR * 2);
      }

      // 命中閃白
      if (boss.hitFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${boss.hitFlash * 0.65})`;
        ctx.fillRect(-headR, headY - headR, headR * 2, headR * 2);
      }
      ctx.restore();

      // 頭像外框
      ctx.lineWidth = 4;
      ctx.strokeStyle = boss.hitFlash > 0 ? '#ef4444' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.stroke();

      // 受傷 OK 繃 (Band-Aid) 貼圖
      if (hpRatio < 0.72) {
        this._drawBandAid(ctx, 26, headY + 12, -0.45);
      }
      if (hpRatio < 0.4) {
        this._drawBandAid(ctx, -28, headY - 26, 0.5);
      }

      // 低血量 / KO 頭頂暈眩旋轉星星
      if (hpRatio < 0.35) {
        const t = performance.now() * 0.006;
        for (let i = 0; i < 3; i++) {
          const ang = t + (i * Math.PI * 2) / 3;
          const sx = Math.cos(ang) * 52;
          const sy = headY - headR - 18 + Math.sin(ang) * 10;
          ctx.font = '20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⭐', sx, sy);
        }
      }

      // 敵人憤怒氣泡台詞
      if (boss.speechTimer > 0 && boss.speechText) {
        this._drawSpeechBubble(ctx, 85, headY - 45, boss.speechText, '#ffffff', '#0f172a');
      }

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
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(-6, -5, 12, 10);
      ctx.restore();
    }

    _drawMinion(ctx, m) {
      ctx.save();
      ctx.translate(m.x, m.y);
      if (m.hitFlash > 0) {
        ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8);
      }

      // 陰影
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 74, 36, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // 小弟身體
      ctx.fillStyle = m.hitFlash > 0 ? '#ffffff' : m.color;
      ctx.beginPath();
      ctx.roundRect(-30, 8, 60, 66, 12);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      // 小弟頭部
      ctx.fillStyle = m.hitFlash > 0 ? '#fecaca' : '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, -18, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 墨鏡/憤怒表情
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-18, -26, 14, 8);
      ctx.fillRect(4, -26, 14, 8);
      ctx.fillRect(-4, -24, 8, 3);

      // 小弟名稱與血條
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-32, -62, 64, 8);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-31, -61, 62 * Math.max(0, m.hp / m.maxHp), 6);

      ctx.font = 'bold 13px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.strokeText(m.name, 0, -68);
      ctx.fillText(m.name, 0, -68);

      ctx.restore();
    }

    _drawEnemyProjectile(ctx, ep) {
      const scale = 0.45 + ep.z * 1.15;
      ctx.save();
      ctx.translate(ep.x, ep.y);
      ctx.scale(scale, scale);

      // 飛來的文字攻擊氣泡 (可射爆)
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-58, -18, 116, 36, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 14px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ep.label, 0, 1);
      ctx.restore();
    }

    _drawPlayerProjectile(ctx, proj) {
      ctx.save();
      ctx.translate(proj.x, proj.y);
      const scale = Math.max(0.35, 1.2 - proj.progress * 0.75);
      ctx.scale(scale, scale);

      if (proj.type === 'rpg') {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, -14, 12, 0, Math.PI * 2);
        ctx.fill();
        // 尾焰
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 22, 10 + Math.random() * 6, 0, Math.PI * 2);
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
      } else if (proj.type === 'plasma') {
        ctx.fillStyle = '#22d3ee';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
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

    _drawSpeechBubble(ctx, x, y, text, bgColor, textColor) {
      ctx.save();
      ctx.font = 'bold 15px "Microsoft JhengHei", sans-serif';
      const tw = ctx.measureText(text).width + 24;
      ctx.fillStyle = bgColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y - 20, tw, 38, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + 12, y);
      ctx.restore();
    }

    /**
     * 繪製第一人稱雙手與武器視角 (Viewmodel)
     */
    _drawFirstPersonWeapon(ctx, w, h, state) {
      const weapon = state.currentWeapon;
      const swayX = (state.mouseX - w * 0.5) * 0.04;
      const swayY = (state.mouseY - h * 0.5) * 0.03;
      const bob = Math.sin(performance.now() * 0.005) * 4;
      const recoil = state.weaponRecoil;

      ctx.save();

      if (weapon.id === 'melee') {
        // 雙手連拳視角 (左右雙手)
        const leftPunch = state.meleeSide === 0 ? recoil * 2.2 : 0;
        const rightPunch = state.meleeSide === 1 ? recoil * 2.2 : 0;

        // 左拳
        this._drawHandFist(ctx, w * 0.24 + swayX, h - 40 + bob - leftPunch, -0.2, false);
        // 右手拿藍白拖
        this._drawHandFist(ctx, w * 0.74 + swayX, h - 36 + bob - rightPunch, 0.25, true);
      } else {
        // 單手 / 雙手持槍視角 (右下角往準星方向指)
        const baseX = w * 0.73 + swayX + recoil * 0.4;
        const baseY = h - 20 + swayY + bob + recoil * 0.95;
        const aimAngle = Math.atan2(state.mouseY - baseY, state.mouseX - baseX) + Math.PI * 0.5;

        ctx.translate(baseX, baseY);
        ctx.rotate(aimAngle * 0.35 - recoil * 0.008);

        // 槍口火焰
        if (state.muzzleFlash > 0) {
          ctx.fillStyle = weapon.id === 'plasma' || weapon.id === 'railgun' ? '#22d3ee' : '#fde047';
          ctx.beginPath();
          ctx.arc(0, -155, 28 * state.muzzleFlash + Math.random() * 10, 0, Math.PI * 2);
          ctx.fill();
        }

        // 依武器類型繪製高辨識度第一人稱模型
        if (weapon.id === 'rpg') {
          // 火箭筒管身
          ctx.fillStyle = '#3f6212';
          ctx.fillRect(-26, -150, 52, 190);
          ctx.fillStyle = '#78350f';
          ctx.fillRect(-30, -90, 60, 45);
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, -155, 20, Math.PI, 0);
          ctx.fill();
        } else if (weapon.id === 'plasma' || weapon.id === 'railgun') {
          // 未來科技武器 (發光能量條)
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = weapon.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(-20, -145, 40, 175, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = weapon.color;
          ctx.fillRect(-5, -135, 10, 110);
        } else if (weapon.id === 'grenade') {
          // 手拿手榴彈
          ctx.fillStyle = '#3f6212';
          ctx.beginPath();
          ctx.arc(0, -85, 34, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#bef264';
          ctx.lineWidth = 3;
          ctx.stroke();
        } else {
          // 現代槍械 (手槍/衝鋒槍/霰彈槍/步槍)
          const barrelW = weapon.id === 'pistol' ? 22 : weapon.id === 'shotgun' ? 30 : 26;
          const barrelH = weapon.id === 'pistol' ? 120 : 165;
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-barrelW / 2, -barrelH, barrelW, barrelH + 20);
          ctx.fillStyle = '#475569';
          ctx.fillRect(-barrelW / 2 + 4, -barrelH + 10, barrelW - 8, barrelH - 30);
        }

        // 持槍右手手套
        ctx.fillStyle = '#fde68a';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-22, -25, 44, 65, 14);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawHandFist(ctx, x, y, angle, hasSlipper) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      if (hasSlipper) {
        // 藍白拖武器
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(-34, -145, 68, 120, 26);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(-30, -100, 60, 24);
      }
      // 拳頭
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-36, -45, 72, 95, 22);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawCrosshair(ctx, state) {
      const x = state.mouseX;
      const y = state.mouseY;
      const spread = 12 + state.weaponRecoil * 0.45;
      const color = state.currentWeapon.color || '#22d3ee';

      ctx.save();
      ctx.translate(x, y);

      // 準心四線
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-spread - 10, 0);
      ctx.lineTo(-spread, 0);
      ctx.moveTo(spread, 0);
      ctx.lineTo(spread + 10, 0);
      ctx.moveTo(0, -spread - 10);
      ctx.lineTo(0, -spread);
      ctx.moveTo(0, spread);
      ctx.lineTo(0, spread + 10);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Hit-Marker 命中叉叉回饋
      if (state.hitMarkerTimer > 0) {
        ctx.strokeStyle = state.hitMarkerCrit ? '#facc15' : '#ef4444';
        ctx.lineWidth = state.hitMarkerCrit ? 4 : 2.5;
        const r1 = 6;
        const r2 = 16;
        ctx.beginPath();
        ctx.moveTo(-r2, -r2);
        ctx.lineTo(-r1, -r1);
        ctx.moveTo(r2, -r2);
        ctx.lineTo(r1, -r1);
        ctx.moveTo(-r2, r2);
        ctx.lineTo(-r1, r1);
        ctx.moveTo(r2, r2);
        ctx.lineTo(r1, r1);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  Game.Renderer = Renderer;
})(window);
