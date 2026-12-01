/**
 * @file main.js
 * @description 壓力爆破 FPS — 核心遊戲迴圈、物理判定、AI 召喚與輸入控制
 * 📌 功能意圖：整合武器切換 (GTA 輪盤與快捷鍵)、滑鼠射擊與自動連發、敵方彈幕攔截、
 *    我方 HP/SP 雙資源系統、技能值自動恢復，以及老闆/同事/女友階段性召喚小弟機制。
 */
(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  class StressBusterGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.renderer = new Game.Renderer(this.canvas);
      this.customFaceImg = null;
      this.selectedPersonaId = 'boss';
      this.running = false;
      this.wheelOpen = false;
      this.lastTime = 0;

      this.state = {
        playerHp: 100,
        maxPlayerHp: 100,
        playerSp: 100,
        maxPlayerSp: 100,
        spRegenPerSec: 12,
        shieldActive: false,
        dodgeOffset: 0,
        dodgeTarget: 0,
        playerHurtFlash: 0,

        currentWeapon: Game.WEAPONS[1],
        lastFireTime: 0,
        mouseDown: false,
        mouseX: 480,
        mouseY: 280,
        weaponRecoil: 0,
        muzzleFlash: 0,
        shake: 0,
        meleeSide: 0,
        hitMarkerTimer: 0,
        hitMarkerCrit: false,

        boss: null,
        minions: [],
        enemyProjectiles: [],
        playerProjectiles: [],
        beams: [],
        particles: [],
        floatingTexts: [],

        shotsFired: 0,
        shotsHit: 0,
        totalDamage: 0,
        startTime: 0,
        summonedStage1: false,
        summonedStage2: false
      };

      this._bindUI();
      this._resizeCanvas();
      global.addEventListener('resize', () => this._resizeCanvas());
    }

    _resizeCanvas() {
      const container = document.getElementById('stageContainer');
      if (!container) return;
      this.canvas.width = container.clientWidth;
      this.canvas.height = container.clientHeight;
      if (this.state.boss) {
        this.state.boss.baseY = this.canvas.height * 0.44;
      }
    }

    _bindUI() {
      // 身分選擇按鈕
      document.querySelectorAll('.persona-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.persona-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.selectedPersonaId = btn.dataset.persona;
          const persona = Game.PERSONAS[this.selectedPersonaId];
          document.getElementById('enemyNameInput').value = persona.defaultName;
          this._updatePreviewFace();
        });
      });

      // 本機照片上傳 (完全不上傳伺服器)
      const photoInput = document.getElementById('photoUpload');
      photoInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const img = new Image();
          img.onload = () => {
            this.customFaceImg = img;
            this._updatePreviewFace();
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });

      document.getElementById('clearPhotoBtn').addEventListener('click', () => {
        this.customFaceImg = null;
        photoInput.value = '';
        this._updatePreviewFace();
      });

      document.getElementById('startBtn').addEventListener('click', () => this.startGame());
      document.getElementById('restartBtn').addEventListener('click', () => this.startGame());
      document.getElementById('backMenuBtn').addEventListener('click', () => this.showSetupModal());
      document.getElementById('bgmBtn').addEventListener('click', () => {
        const on = Game.audio.toggleBGM();
        document.getElementById('bgmBtn').textContent = on ? '🎵 動感配樂開' : '🎵 配樂關';
      });
      document.getElementById('muteBtn').addEventListener('click', () => {
        Game.audio.muted = !Game.audio.muted;
        document.getElementById('muteBtn').textContent = Game.audio.muted ? '🔇 靜音中' : '🔊 音效開';
      });
      document.getElementById('wheelToggleBtn').addEventListener('click', () => this._toggleWheel());

      // 底部武器列渲染
      this._buildHotbar();
      this._buildWeaponWheel();

      // 畫布滑鼠控制
      this.canvas.addEventListener('mousemove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.state.mouseX = e.clientX - rect.left;
        this.state.mouseY = e.clientY - rect.top;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (!this.running || this.wheelOpen) return;
        if (e.button === 0) {
          this.state.mouseDown = true;
          this._tryFire();
        }
      });

      global.addEventListener('mouseup', () => {
        this.state.mouseDown = false;
      });

      // 滾輪切槍
      this.canvas.addEventListener('wheel', (e) => {
        if (!this.running) return;
        e.preventDefault();
        const idx = Game.WEAPONS.findIndex((w) => w.id === this.state.currentWeapon.id);
        const next = (idx + (e.deltaY > 0 ? 1 : -1) + Game.WEAPONS.length) % Game.WEAPONS.length;
        this.selectWeapon(Game.WEAPONS[next].slot);
      }, { passive: false });

      // 鍵盤快捷鍵 (1-9 切槍, Q/Tab 輪盤, A/D 閃避, Space 防護罩)
      global.addEventListener('keydown', (e) => {
        if (!this.running) return;
        if (e.key >= '1' && e.key <= '9') {
          this.selectWeapon(parseInt(e.key, 10));
        } else if (e.key === 'q' || e.key === 'Q' || e.key === 'Tab') {
          e.preventDefault();
          this._toggleWheel();
        } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
          this.state.dodgeTarget = -75;
        } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
          this.state.dodgeTarget = 75;
        } else if (e.code === 'Space') {
          e.preventDefault();
          this.state.shieldActive = true;
        }
      });

      global.addEventListener('keyup', (e) => {
        if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft' || e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
          this.state.dodgeTarget = 0;
        } else if (e.code === 'Space') {
          this.state.shieldActive = false;
        }
      });

      this._updatePreviewFace();
    }

    _updatePreviewFace() {
      const preview = document.getElementById('facePreview');
      if (this.customFaceImg) {
        preview.src = this.customFaceImg.src;
      } else {
        preview.src = Game.createPresetFaceCanvas(this.selectedPersonaId).toDataURL();
      }
    }

    _buildHotbar() {
      const bar = document.getElementById('weaponHotbar');
      bar.innerHTML = '';
      Game.WEAPONS.forEach((w) => {
        const el = document.createElement('button');
        el.className = 'hotbar-slot';
        el.dataset.slot = w.slot;
        el.innerHTML = `
          <span class="slot-num">${w.slot}</span>
          <span class="slot-icon">${w.icon}</span>
          <span class="slot-name">${w.shortName}</span>
          ${w.spCost > 0 ? `<span class="slot-sp">⚡${w.spCost}</span>` : ''}
        `;
        el.addEventListener('click', () => this.selectWeapon(w.slot));
        bar.appendChild(el);
      });
    }

    _buildWeaponWheel() {
      const grid = document.getElementById('wheelGrid');
      grid.innerHTML = '';
      Game.WEAPONS.forEach((w) => {
        const card = document.createElement('button');
        card.className = 'wheel-card';
        card.dataset.slot = w.slot;
        card.innerHTML = `
          <div class="wheel-cat">${w.category}</div>
          <div class="wheel-icon">${w.icon}</div>
          <div class="wheel-title">[${w.slot}] ${w.name}</div>
          <div class="wheel-desc">${w.desc}</div>
        `;
        card.addEventListener('click', () => {
          this.selectWeapon(w.slot);
          this._toggleWheel(false);
        });
        grid.appendChild(card);
      });
    }

    _toggleWheel(forceState) {
      this.wheelOpen = typeof forceState === 'boolean' ? forceState : !this.wheelOpen;
      document.getElementById('weaponWheelModal').classList.toggle('hidden', !this.wheelOpen);
    }

    selectWeapon(slot) {
      const weapon = Game.getWeaponBySlot(slot);
      this.state.currentWeapon = weapon;
      Game.audio.playSwitch();
      document.querySelectorAll('.hotbar-slot').forEach((el) => {
        el.classList.toggle('active', parseInt(el.dataset.slot, 10) === weapon.slot);
      });
      document.getElementById('currentWeaponLabel').textContent = `${weapon.icon} ${weapon.name}（${weapon.category}）`;
    }

    showSetupModal() {
      this.running = false;
      Game.audio.stopBGM();
      document.getElementById('resultModal').classList.add('hidden');
      document.getElementById('setupModal').classList.remove('hidden');
    }

    startGame() {
      Game.audio.init();
      Game.audio.intenseMode = false;
      Game.audio.startBGM();
      this._resizeCanvas();

      const persona = Game.PERSONAS[this.selectedPersonaId];
      const customName = document.getElementById('enemyNameInput').value.trim() || persona.defaultName;
      const faceImg = this.customFaceImg || Game.createPresetFaceCanvas(this.selectedPersonaId);

      const s = this.state;
      s.playerHp = s.maxPlayerHp;
      s.playerSp = s.maxPlayerSp;
      s.shieldActive = false;
      s.dodgeOffset = 0;
      s.dodgeTarget = 0;
      s.playerHurtFlash = 0;
      s.minions = [];
      s.enemyProjectiles = [];
      s.playerProjectiles = [];
      s.beams = [];
      s.particles = [];
      s.floatingTexts = [];
      s.shotsFired = 0;
      s.shotsHit = 0;
      s.totalDamage = 0;
      s.startTime = performance.now();
      s.summonedStage1 = false;
      s.summonedStage2 = false;

      s.boss = {
        name: customName,
        persona,
        faceImage: faceImg,
        hp: persona.maxHp,
        maxHp: persona.maxHp,
        x: this.canvas.width * 0.5,
        y: this.canvas.height * 0.44,
        baseY: this.canvas.height * 0.44,
        vx: 95,
        headRadius: 56,
        hitFlash: 0,
        attackTimer: 1.8,
        speechText: '',
        speechTimer: 0
      };

      document.getElementById('bossNameHud').textContent = `${persona.title}：${customName}`;
      document.getElementById('setupModal').classList.add('hidden');
      document.getElementById('resultModal').classList.add('hidden');
      this._toggleWheel(false);
      this.selectWeapon(2);

      this.running = true;
      this.lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }

    _loop(now) {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!this.wheelOpen) {
        this._update(dt, now);
      }
      this.renderer.render(this.state);
      this._updateHud();

      requestAnimationFrame((t) => this._loop(t));
    }

    _update(dt, now) {
      const s = this.state;

      // 自動連發武器
      if (s.mouseDown && s.currentWeapon.auto) {
        this._tryFire();
      }

      // 技能值自動恢復 (舉盾時停止回復並微幅消耗)
      if (s.shieldActive) {
        s.playerSp = Math.max(0, s.playerSp - 14 * dt);
        if (s.playerSp <= 0) s.shieldActive = false;
      } else {
        s.playerSp = Math.min(s.maxPlayerSp, s.playerSp + s.spRegenPerSec * dt);
      }

      // 平滑閃避偏移
      s.dodgeOffset += (s.dodgeTarget - s.dodgeOffset) * Math.min(1, dt * 14);
      s.weaponRecoil = Math.max(0, s.weaponRecoil - dt * 160);
      s.muzzleFlash = Math.max(0, s.muzzleFlash - dt * 10);
      s.shake = Math.max(0, s.shake - dt * 48);
      s.playerHurtFlash = Math.max(0, s.playerHurtFlash - dt * 3);
      s.hitMarkerTimer = Math.max(0, s.hitMarkerTimer - dt);

      // Boss AI 移動、反擊與召喚
      const boss = s.boss;
      if (boss && boss.hp > 0) {
        const hpRatio = boss.hp / boss.maxHp;
        const speedMult = hpRatio < 0.4 ? 1.75 : hpRatio < 0.7 ? 1.35 : 1.0;
        boss.x += boss.vx * speedMult * dt;
        boss.y = boss.baseY + Math.sin(now * 0.0035) * 12;

        const margin = 130;
        if (boss.x < margin) {
          boss.x = margin;
          boss.vx = Math.abs(boss.vx);
        } else if (boss.x > this.canvas.width - margin) {
          boss.x = this.canvas.width - margin;
          boss.vx = -Math.abs(boss.vx);
        }

        boss.hitFlash = Math.max(0, boss.hitFlash - dt * 6);
        boss.speechTimer = Math.max(0, boss.speechTimer - dt);

        // 敵方反擊彈幕
        boss.attackTimer -= dt;
        if (boss.attackTimer <= 0) {
          this._spawnEnemyProjectile(boss.x, boss.y - 30, boss.persona);
          boss.attackTimer = hpRatio < 0.4 ? 1.45 : 2.15;
        }

        // 70% 與 35% 血量時召喚小弟 / 家人團
        if (!s.summonedStage1 && hpRatio <= 0.72) {
          s.summonedStage1 = true;
          this._summonMinions(boss, 2);
        }
        if (!s.summonedStage2 && hpRatio <= 0.38) {
          s.summonedStage2 = true;
          Game.audio.intenseMode = true;
          this._summonMinions(boss, 3);
        }
      }

      // 更新小弟 / 親友團
      for (let i = s.minions.length - 1; i >= 0; i--) {
        const m = s.minions[i];
        m.hitFlash = Math.max(0, m.hitFlash - dt * 6);
        m.x += m.vx * dt;
        if (m.x < 70 || m.x > this.canvas.width - 70) m.vx *= -1;
        m.attackTimer -= dt;
        if (m.attackTimer <= 0) {
          this._spawnEnemyProjectile(m.x, m.y - 10, s.boss.persona, m.quote);
          m.attackTimer = 3.2;
        }
        if (m.hp <= 0) {
          this._spawnExplosionParticles(m.x, m.y, '#fb923c', 18);
          s.minions.splice(i, 1);
        }
      }

      // 更新敵方飛來彈幕
      for (let i = s.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = s.enemyProjectiles[i];
        ep.z += dt * 0.52;
        ep.x += ep.vx * dt;
        ep.y += ep.vy * dt;
        if (ep.z >= 1.0) {
          // 命中玩家判定 (閃避或舉盾可減免)
          const dodged = Math.abs(s.dodgeOffset) > 45;
          if (s.shieldActive) {
            Game.audio.playShieldBlock();
            this._addFloatingText(this.canvas.width * 0.5, this.canvas.height * 0.65, '🛡️ 護盾格擋!', '#38bdf8', false);
          } else if (dodged) {
            this._addFloatingText(this.canvas.width * 0.5, this.canvas.height * 0.65, '💨 閃避成功!', '#4ade80', false);
          } else {
            s.playerHp = Math.max(0, s.playerHp - 12);
            s.playerHurtFlash = 1;
            s.shake = Math.max(s.shake, 12);
            Game.audio.playPlayerHurt();
            if (s.playerHp <= 0) {
              this._finishGame(false);
            }
          }
          s.enemyProjectiles.splice(i, 1);
        }
      }

      // 更新我方飛行投射物 (手榴彈、RPG 火箭彈)
      for (let i = s.playerProjectiles.length - 1; i >= 0; i--) {
        const p = s.playerProjectiles[i];
        p.progress += dt / p.duration;
        p.x = p.startX + (p.targetX - p.startX) * p.progress;
        const arc = p.type === 'grenade' ? -Math.sin(p.progress * Math.PI) * 95 : 0;
        p.y = p.startY + (p.targetY - p.startY) * p.progress + arc;

        if (p.type === 'rpg') {
          s.particles.push({
            x: p.x,
            y: p.y + 10,
            vx: (Math.random() - 0.5) * 30,
            vy: 20,
            size: 6,
            color: '#94a3b8',
            life: 0.25,
            maxLife: 0.25
          });
        }

        if (p.progress >= 1) {
          this._triggerExplosion(p.targetX, p.targetY, p.damage, p.aoeRadius);
          s.playerProjectiles.splice(i, 1);
        }
      }

      // 更新光束、粒子、飄浮文字
      for (let i = s.beams.length - 1; i >= 0; i--) {
        s.beams[i].life -= dt;
        if (s.beams[i].life <= 0) s.beams.splice(i, 1);
      }
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }
      for (let i = s.floatingTexts.length - 1; i >= 0; i--) {
        const ft = s.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt;
        if (ft.life <= 0) s.floatingTexts.splice(i, 1);
      }
    }

    _tryFire() {
      const now = performance.now();
      const s = this.state;
      const w = s.currentWeapon;

      if (now - s.lastFireTime < w.fireRateMs) return;
      if (w.spCost > 0 && s.playerSp < w.spCost) {
        Game.audio.playNoEnergy();
        this._addFloatingText(s.mouseX, s.mouseY - 25, '⚡ 技能值不足！', '#facc15', false);
        s.lastFireTime = now;
        return;
      }

      s.lastFireTime = now;
      s.playerSp = Math.max(0, s.playerSp - w.spCost);
      s.weaponRecoil = w.recoil;
      s.muzzleFlash = w.id === 'melee' || w.id === 'grenade' ? 0 : 1;
      s.shake = Math.max(s.shake, w.shake);
      s.meleeSide = 1 - s.meleeSide;
      s.shotsFired++;

      Game.audio.playWeapon(w.id);

      const muzzleX = this.canvas.width * 0.7;
      const muzzleY = this.canvas.height - 60;

      // 投擲手榴彈 / 發射 RPG 火箭彈
      if (w.id === 'grenade' || w.id === 'rpg') {
        s.playerProjectiles.push({
          type: w.id,
          startX: muzzleX,
          startY: muzzleY,
          x: muzzleX,
          y: muzzleY,
          targetX: s.mouseX,
          targetY: s.mouseY,
          progress: 0,
          duration: w.id === 'rpg' ? 0.24 : 0.42,
          damage: w.damage,
          aoeRadius: w.aoeRadius
        });
        return;
      }

      // 未來武器：光束特效
      if (w.id === 'plasma' || w.id === 'railgun') {
        s.beams.push({
          x1: muzzleX,
          y1: muzzleY,
          x2: s.mouseX,
          y2: s.mouseY,
          color: w.color,
          width: w.id === 'railgun' ? 14 : 6,
          life: w.id === 'railgun' ? 0.28 : 0.11,
          maxLife: w.id === 'railgun' ? 0.28 : 0.11
        });
      }

      // 逐發彈丸進行命中判定
      let anyHit = false;
      let anyCrit = false;

      for (let i = 0; i < w.pellets; i++) {
        const hitX = s.mouseX + (Math.random() - 0.5) * w.spread;
        const hitY = s.mouseY + (Math.random() - 0.5) * w.spread;
        const result = this._checkPointHit(hitX, hitY, w);
        if (result.hit) {
          anyHit = true;
          if (result.crit) anyCrit = true;
        }
      }

      if (anyHit) {
        s.shotsHit++;
        s.hitMarkerTimer = 0.14;
        s.hitMarkerCrit = anyCrit;
        Game.audio.playHitMarker(anyCrit);
        if (w.spGainOnHit > 0) {
          s.playerSp = Math.min(s.maxPlayerSp, s.playerSp + w.spGainOnHit);
        }
      }
    }

    _checkPointHit(hx, hy, weapon) {
      const s = this.state;
      let hit = false;
      let crit = false;

      // 1. 優先檢查是否射爆敵方飛來彈幕
      for (let i = s.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = s.enemyProjectiles[i];
        if (Math.hypot(hx - ep.x, hy - ep.y) < 55) {
          this._spawnExplosionParticles(ep.x, ep.y, '#fef08a', 10);
          this._addFloatingText(ep.x, ep.y, '💥 攔截!', '#4ade80', false);
          s.enemyProjectiles.splice(i, 1);
          return { hit: true, crit: false };
        }
      }

      // 2. 檢查是否打到小弟 (若非貫穿武器，會擋住後方 Boss)
      for (const m of s.minions) {
        if (Math.abs(hx - m.x) < 34 && Math.abs(hy - m.y) < 62) {
          const dmg = Math.round(weapon.damage);
          m.hp -= dmg;
          m.hitFlash = 1;
          s.totalDamage += dmg;
          this._spawnExplosionParticles(hx, hy, weapon.color, 6);
          this._addFloatingText(hx, hy - 20, `-${dmg}`, '#fb923c', false);
          hit = true;
          if (!weapon.piercing) return { hit: true, crit: false };
        }
      }

      // 3. 檢查是否打到主 Boss
      const boss = s.boss;
      if (boss && boss.hp > 0) {
        const bx = boss.x + s.dodgeOffset * -0.35;
        const headCenterY = boss.y - 44;
        const distHead = Math.hypot(hx - bx, hy - headCenterY);
        const inBody = Math.abs(hx - bx) < 62 && hy > boss.y + 15 && hy < boss.y + 140;

        if (distHead <= boss.headRadius) {
          const dmg = Math.round(weapon.damage * 1.6);
          this._damageBoss(dmg, hx, hy, true, weapon.color);
          hit = true;
          crit = true;
        } else if (inBody) {
          const dmg = Math.round(weapon.damage);
          this._damageBoss(dmg, hx, hy, false, weapon.color);
          hit = true;
        }
      }

      return { hit, crit };
    }

    _triggerExplosion(cx, cy, baseDmg, radius) {
      const s = this.state;
      Game.audio.playExplosion();
      s.shake = Math.max(s.shake, 28);
      this._spawnExplosionParticles(cx, cy, '#f97316', 36);
      this._spawnExplosionParticles(cx, cy, '#facc15', 22);

      // 範圍清空彈幕
      for (let i = s.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = s.enemyProjectiles[i];
        if (Math.hypot(ep.x - cx, ep.y - cy) <= radius) {
          s.enemyProjectiles.splice(i, 1);
        }
      }

      // 範圍炸傷小弟
      for (const m of s.minions) {
        const d = Math.hypot(m.x - cx, m.y - cy);
        if (d <= radius) {
          const dmg = Math.round(baseDmg * (1 - d / (radius * 1.6)));
          m.hp -= dmg;
          m.hitFlash = 1;
          s.totalDamage += dmg;
          this._addFloatingText(m.x, m.y - 30, `-${dmg}`, '#facc15', true);
        }
      }

      // 範圍炸傷 Boss
      const boss = s.boss;
      if (boss && boss.hp > 0) {
        const bx = boss.x + s.dodgeOffset * -0.35;
        const d = Math.hypot(bx - cx, boss.y - cy);
        if (d <= radius + 45) {
          const dmg = Math.round(baseDmg * Math.max(0.45, 1 - d / (radius * 2)));
          this._damageBoss(dmg, bx, boss.y - 40, true, '#ef4444');
          s.shotsHit++;
          s.hitMarkerTimer = 0.2;
          s.hitMarkerCrit = true;
        }
      }
    }

    _damageBoss(dmg, x, y, isCrit, color) {
      const s = this.state;
      const boss = s.boss;
      boss.hp = Math.max(0, boss.hp - dmg);
      boss.hitFlash = 1;
      s.totalDamage += dmg;
      this._spawnExplosionParticles(x, y, color, isCrit ? 12 : 7);
      this._addFloatingText(x, y - 16, isCrit ? `💥 爆頭 -${dmg}!` : `-${dmg}`, isCrit ? '#facc15' : '#ffffff', isCrit);

      if (Math.random() < 0.26 && boss.speechTimer <= 0) {
        const quotes = boss.persona.hitQuotes;
        boss.speechText = quotes[Math.floor(Math.random() * quotes.length)];
        boss.speechTimer = 1.6;
      }

      if (boss.hp <= 0) {
        this._spawnExplosionParticles(boss.x, boss.y, '#facc15', 45);
        Game.audio.playKO();
        setTimeout(() => this._finishGame(true), 950);
      }
    }

    _summonMinions(boss, count) {
      Game.audio.playSummonAlert();
      const templates = boss.persona.minions;
      this._addFloatingText(this.canvas.width * 0.5, 110, boss.persona.summonTitle, '#f43f5e', true);
      for (let i = 0; i < count; i++) {
        const tpl = templates[i % templates.length];
        this.state.minions.push({
          name: tpl.name,
          hp: tpl.hp,
          maxHp: tpl.hp,
          color: tpl.color,
          quote: tpl.quote,
          x: 160 + ((this.canvas.width - 320) / (count + 1)) * (i + 1),
          y: boss.baseY + 75,
          vx: (i % 2 === 0 ? 1 : -1) * (55 + Math.random() * 40),
          hitFlash: 0,
          attackTimer: 1.5 + i * 0.8
        });
      }
    }

    _spawnEnemyProjectile(sx, sy, persona, customLabel) {
      const labels = persona.attackLabels;
      const label = customLabel || labels[Math.floor(Math.random() * labels.length)];
      const tx = this.canvas.width * 0.5 + (Math.random() - 0.5) * 160;
      const ty = this.canvas.height * 0.72;
      this.state.enemyProjectiles.push({
        x: sx,
        y: sy,
        vx: (tx - sx) * 0.45,
        vy: (ty - sy) * 0.45,
        z: 0,
        label
      });
    }

    _spawnExplosionParticles(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 260;
        this.state.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 3 + Math.random() * 7,
          color,
          life: 0.35 + Math.random() * 0.3,
          maxLife: 0.65
        });
      }
    }

    _addFloatingText(x, y, text, color, isCrit) {
      this.state.floatingTexts.push({
        x,
        y,
        vy: -55,
        text,
        color,
        isCrit,
        life: 0.8,
        maxLife: 0.8
      });
    }

    _updateHud() {
      const s = this.state;
      document.getElementById('playerHpFill').style.width = `${(s.playerHp / s.maxPlayerHp) * 100}%`;
      document.getElementById('playerHpText').textContent = `${Math.ceil(s.playerHp)} / ${s.maxPlayerHp}`;
      document.getElementById('playerSpFill').style.width = `${(s.playerSp / s.maxPlayerSp) * 100}%`;
      document.getElementById('playerSpText').textContent = `${Math.floor(s.playerSp)} / ${s.maxPlayerSp}`;

      if (s.boss) {
        const pct = Math.max(0, (s.boss.hp / s.boss.maxHp) * 100);
        document.getElementById('bossHpFill').style.width = `${pct}%`;
        document.getElementById('bossHpText').textContent = `${Math.ceil(s.boss.hp)} / ${s.boss.maxHp}`;
      }
    }

    _finishGame(victory) {
      this.running = false;
      Game.audio.stopBGM();
      const elapsed = ((performance.now() - this.state.startTime) / 1000).toFixed(1);
      const acc = this.state.shotsFired > 0 ? Math.round((this.state.shotsHit / this.state.shotsFired) * 100) : 0;

      document.getElementById('resultTitle').textContent = victory ? '🎉 大獲全勝！壓力徹底釋放！' : '😵 體力不支！被情緒彈幕淹沒了';
      document.getElementById('resultStats').innerHTML = `
        <div>🎯 對目標造成總傷害：<strong>${this.state.totalDamage}</strong></div>
        <div>⏱️ 戰鬥耗時：<strong>${elapsed} 秒</strong></div>
        <div>🔫 命中率：<strong>${acc}%</strong> (${this.state.shotsHit}/${this.state.shotsFired})</div>
      `;
      document.getElementById('resultModal').classList.remove('hidden');
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    Game.instance = new StressBusterGame();
  });
})(window);
