/**
 * @file main.js
 * @description 壓力爆破 FPS v2.0 — 核心迴圈、GTA 環狀時停輪盤、隻狼彈反與手機觸控支援
 * 📌 功能意圖：整合極簡行動自適應 HUD、9 分割環狀武器輪盤（開啟時暫停時間）、
 *    勇者鬥惡龍元素魔法彈幕、隻狼式精準彈反（頓幀＋打鐵音效＋反彈破防）、連擊計數與觸控射擊。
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
        playerHp: 150,
        maxPlayerHp: 150,
        coverHp: 150,
        maxCoverHp: 150,
        inCover: true,
        playerSp: 100,
        maxPlayerSp: 100,
        spRegenPerSec: 14,
        charging: false,
        chargeRatio: 0,
        dodgeOffset: 0,
        dodgeTarget: 0,
        playerHurtFlash: 0,

        parryWindowTimer: 0,
        parryCooldownTimer: 0,
        parryFlashTimer: 0,
        parrySuccessFlash: false,
        hitStopTimer: 0,
        combo: 0,
        comboTimer: 0,

        currentWeapon: Game.WEAPONS[1],
        lastFireTime: 0,
        mouseDown: false,
        mouseX: 480,
        mouseY: 280,
        joyActive: false,
        joyVecX: 0,
        joyVecY: 0,
        isTouchDevice: false,
        uiScale: 1,
        weaponRecoil: 0,
        muzzleFlash: 0,
        shake: 0,
        meleeSide: 0,
        hitMarkerTimer: 0,
        hitMarkerCrit: false,

        boss: null,
        minions: [],
        missiles: [],
        redCircles: [],
        redCircleTimer: 0,
        lootDrones: [],
        droneSpawnTimer: 5.5,
        attachments: { optic: false, mag: false, ubgl: false, stock: false },
        unlockedWeapons: new Set(Game.WEAPONS.filter((w) => !w.airdropOnly).map((w) => w.id)),
        ubglCounter: 0,
        enemyProjectiles: [],
        reflectedProjectiles: [],
        playerProjectiles: [],
        beams: [],
        particles: [],
        floatingTexts: [],
        mangaSfx: [],

        shotsFired: 0,
        shotsHit: 0,
        parryCount: 0,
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
        document.getElementById('bgmBtn').classList.toggle('is-muted', !on);
      });

      document.getElementById('muteBtn').addEventListener('click', () => {
        Game.audio.muted = !Game.audio.muted;
        document.getElementById('muteBtn').classList.toggle('is-muted', Game.audio.muted);
      });

      document.getElementById('wheelToggleBtn').addEventListener('click', () => this._toggleWheel());
      document.getElementById('parryBtn').addEventListener('click', () => this._triggerParry());
      document.getElementById('parryBtn').addEventListener('touchstart', (e) => {
        e.preventDefault();
        this._triggerParry();
      }, { passive: false });

      this._buildRadialWheel();
      this._bindJoystick();

      // 桌面滑鼠控制
      this.canvas.addEventListener('mousemove', (e) => {
        this.state.isTouchDevice = false;
        const rect = this.canvas.getBoundingClientRect();
        this.state.mouseX = e.clientX - rect.left;
        this.state.mouseY = e.clientY - rect.top;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (!this.running || this.wheelOpen) return;
        if (e.button === 0) {
          this.state.mouseDown = true;
          if (this.state.currentWeapon.chargeable) {
            this.state.charging = true;
            this.state.chargeRatio = 0;
          } else {
            this._tryFire();
          }
        } else if (e.button === 2) {
          this._triggerParry();
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      global.addEventListener('mouseup', () => {
        if (this.state.charging) {
          this._releaseChargedFire();
        }
        this.state.mouseDown = false;
        this.state.charging = false;
        this.state.chargeRatio = 0;
      });

      // 妮姬正統單指流：按住螢幕滑動＝瞄準（準心固定在手指上方 95px 不遮頭目）＋自動開火／蓄力；放手＝瞬間蹲回掩體！
      this.canvas.addEventListener('touchstart', (e) => {
        if (!this.running || this.wheelOpen) return;
        e.preventDefault();
        this.state.isTouchDevice = true;
        const touch = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();
        this.state.mouseX = Math.max(20, Math.min(this.canvas.width - 20, touch.clientX - rect.left));
        this.state.mouseY = Math.max(40, Math.min(this.canvas.height - 60, touch.clientY - rect.top - 95));
        this.state.mouseDown = true;
        if (this.state.currentWeapon.chargeable) {
          this.state.charging = true;
          this.state.chargeRatio = 0;
        } else {
          this._tryFire();
        }
      }, { passive: false });

      this.canvas.addEventListener('touchmove', (e) => {
        if (!this.running || this.wheelOpen) return;
        e.preventDefault();
        const touch = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();
        this.state.mouseX = Math.max(20, Math.min(this.canvas.width - 20, touch.clientX - rect.left));
        this.state.mouseY = Math.max(40, Math.min(this.canvas.height - 60, touch.clientY - rect.top - 95));
      }, { passive: false });

      const endTouchFire = () => {
        if (this.state.charging) {
          this._releaseChargedFire();
        }
        this.state.mouseDown = false;
        this.state.charging = false;
        this.state.chargeRatio = 0;
      };
      this.canvas.addEventListener('touchend', endTouchFire);
      this.canvas.addEventListener('touchcancel', endTouchFire);

      // 滾輪切槍
      this.canvas.addEventListener('wheel', (e) => {
        if (!this.running) return;
        e.preventDefault();
        const idx = Game.WEAPONS.findIndex((w) => w.id === this.state.currentWeapon.id);
        const next = (idx + (e.deltaY > 0 ? 1 : -1) + Game.WEAPONS.length) % Game.WEAPONS.length;
        this.selectWeapon(Game.WEAPONS[next].slot);
      }, { passive: false });

      // 鍵盤快捷鍵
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
          this._triggerParry();
        }
      });

      global.addEventListener('keyup', (e) => {
        if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft' || e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
          this.state.dodgeTarget = 0;
        }
      });

      this._updatePreviewFace();
    }

    /**
     * 綁定現代簡約圓形虛擬瞄準搖桿（1:1 即時位移追蹤：手指停，準心 0 毫秒立刻煞停，絕不漂移！）
     */
    _bindJoystick() {
      const zone = document.getElementById('aimJoystick');
      const knob = document.getElementById('aimKnob');
      if (!zone || !knob) return;
      const maxR = 36;
      const sensitivity = 4.2; // 在 92px 圓圈內輕滑即可輕鬆指到螢幕四個角落
      let prevX = null;
      let prevY = null;

      const moveStick = (clientX, clientY) => {
        const rect = zone.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        let kx = clientX - cx;
        let ky = clientY - cy;
        const dist = Math.hypot(kx, ky);
        if (dist > maxR) {
          kx = (kx / dist) * maxR;
          ky = (ky / dist) * maxR;
        }
        knob.style.transform = `translate(${kx}px, ${ky}px)`;

        // 1:1 即時增量移動準心：手指一停，dx/dy 立刻為 0，準心完全不往前滑！
        if (prevX !== null && prevY !== null) {
          const dx = (clientX - prevX) * sensitivity;
          const dy = (clientY - prevY) * sensitivity;
          this.state.mouseX = Math.max(20, Math.min(this.canvas.width - 20, this.state.mouseX + dx));
          this.state.mouseY = Math.max(24, Math.min(this.canvas.height - 40, this.state.mouseY + dy));
        }
        prevX = clientX;
        prevY = clientY;
      };

      const startStick = (clientX, clientY) => {
        if (!this.running || this.wheelOpen) return;
        this.state.joyActive = true;
        this.state.isTouchDevice = true;
        zone.classList.add('active');
        prevX = clientX;
        prevY = clientY;
        moveStick(clientX, clientY);
        this.state.mouseDown = true;
        if (this.state.currentWeapon.chargeable) {
          this.state.charging = true;
          this.state.chargeRatio = 0;
        } else {
          this._tryFire();
        }
      };

      const endStick = () => {
        if (!this.state.joyActive) return;
        if (this.state.charging) {
          this._releaseChargedFire();
        }
        this.state.joyActive = false;
        prevX = null;
        prevY = null;
        this.state.mouseDown = false;
        this.state.charging = false;
        this.state.chargeRatio = 0;
        zone.classList.remove('active');
        knob.style.transform = 'translate(0px, 0px)';
      };

      zone.addEventListener('touchstart', (e) => {
        e.preventDefault();
        const t = e.touches[0];
        startStick(t.clientX, t.clientY);
      }, { passive: false });

      zone.addEventListener('touchmove', (e) => {
        if (!this.state.joyActive) return;
        e.preventDefault();
        const t = e.touches[0];
        moveStick(t.clientX, t.clientY);
      }, { passive: false });

      zone.addEventListener('touchend', (e) => {
        e.preventDefault();
        endStick();
      }, { passive: false });
      zone.addEventListener('touchcancel', endStick);

      zone.addEventListener('mousedown', (e) => {
        e.preventDefault();
        startStick(e.clientX, e.clientY);
      });
      global.addEventListener('mousemove', (e) => {
        if (this.state.joyActive) moveStick(e.clientX, e.clientY);
      });
      global.addEventListener('mouseup', () => {
        if (this.state.joyActive) endStick();
      });
    }

    _updatePreviewFace() {
      const preview = document.getElementById('facePreview');
      if (this.customFaceImg) {
        preview.src = this.customFaceImg.src;
      } else {
        preview.src = Game.createPresetFaceCanvas(this.selectedPersonaId).toDataURL();
      }
    }

    /**
     * 建立 GTA 風格 360 度環狀武器輪盤 (SVG 扇形 + 圖標)
     */
    _buildRadialWheel() {
      const svg = document.getElementById('radialWheelSvg');
      const hubName = document.getElementById('wheelHubName');
      const hubDesc = document.getElementById('wheelHubDesc');
      svg.innerHTML = '';

      const cx = 200;
      const cy = 200;
      const rOuter = 186;
      const rInner = 74;
      const count = Game.WEAPONS.length;
      const step = (Math.PI * 2) / count;

      Game.WEAPONS.forEach((w, idx) => {
        const a1 = idx * step - Math.PI / 2 - step / 2;
        const a2 = a1 + step;
        const x1 = cx + rOuter * Math.cos(a1);
        const y1 = cy + rOuter * Math.sin(a1);
        const x2 = cx + rOuter * Math.cos(a2);
        const y2 = cy + rOuter * Math.sin(a2);
        const x3 = cx + rInner * Math.cos(a2);
        const y3 = cy + rInner * Math.sin(a2);
        const x4 = cx + rInner * Math.cos(a1);
        const y4 = cy + rInner * Math.sin(a1);

        const d = [
          `M ${x1} ${y1}`,
          `A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2}`,
          `L ${x3} ${y3}`,
          `A ${rInner} ${rInner} 0 0 0 ${x4} ${y4}`,
          'Z'
        ].join(' ');

        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'radial-slice');
        g.dataset.slot = w.slot;

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);

        const midA = (a1 + a2) / 2;
        const iconR = (rOuter + rInner) / 2;
        const ix = cx + iconR * Math.cos(midA);
        const iy = cy + iconR * Math.sin(midA);

        const iconGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        iconGroup.setAttribute('transform', `translate(${ix - 11}, ${iy - 20}) scale(0.92)`);
        iconGroup.setAttribute('class', 'radial-svg-icon');
        iconGroup.innerHTML = Game.WEAPON_SVGS[w.id] || Game.WEAPON_SVGS.pistol;

        const labelText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        labelText.setAttribute('x', ix);
        labelText.setAttribute('y', iy + 18);
        labelText.setAttribute('class', 'radial-label');
        const isLocked = !this.state.unlockedWeapons.has(w.id);
        if (isLocked) g.classList.add('locked');
        labelText.textContent = isLocked ? '🔒 空投' : w.shortName;

        g.appendChild(path);
        g.appendChild(iconGroup);
        g.appendChild(labelText);

        const previewFn = () => {
          const locked = !this.state.unlockedWeapons.has(w.id);
          hubName.textContent = locked ? `🔒 ${w.name}` : w.name;
          hubDesc.textContent = locked ? '打爆補給無人機即可空投解鎖' : `${w.category}${w.spCost > 0 ? ` ・ 耗能 ${w.spCost}` : ' ・ 零消耗'}`;
        };

        g.addEventListener('mouseenter', previewFn);
        g.addEventListener('click', () => {
          if (!this.state.unlockedWeapons.has(w.id)) {
            Game.audio.playNoEnergy();
            return;
          }
          this.selectWeapon(w.slot);
          this._toggleWheel(false);
        });

        svg.appendChild(g);
      });
    }

    _toggleWheel(forceState) {
      this.wheelOpen = typeof forceState === 'boolean' ? forceState : !this.wheelOpen;
      const modal = document.getElementById('weaponWheelModal');
      modal.classList.toggle('hidden', !this.wheelOpen);
      if (this.wheelOpen) {
        this.state.mouseDown = false;
        const w = this.state.currentWeapon;
        document.getElementById('wheelHubName').textContent = w.name;
        document.getElementById('wheelHubDesc').textContent = `${w.category}${w.spCost > 0 ? ` ・ 耗能 ${w.spCost}` : ' ・ 零消耗'}`;
        document.querySelectorAll('.radial-slice').forEach((el) => {
          el.classList.toggle('active', parseInt(el.dataset.slot, 10) === w.slot);
        });
      }
    }

    selectWeapon(slot) {
      const weapon = Game.getWeaponBySlot(slot);
      this.state.currentWeapon = weapon;
      Game.audio.playSwitch();
      document.getElementById('wheelToggleBtn').innerHTML = `${Game.getWeaponSvg(weapon.id, 17)} <span>${weapon.shortName}</span> <small>[Q]</small>`;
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
      s.mouseX = this.canvas.width * 0.5;
      s.mouseY = this.canvas.height * 0.42;
      s.playerHp = s.maxPlayerHp;
      s.coverHp = s.maxCoverHp;
      s.inCover = true;
      s.charging = false;
      s.chargeRatio = 0;
      s.playerSp = s.maxPlayerSp;
      s.dodgeOffset = 0;
      s.dodgeTarget = 0;
      s.playerHurtFlash = 0;
      s.parryWindowTimer = 0;
      s.parryCooldownTimer = 0;
      s.parryFlashTimer = 0;
      s.hitStopTimer = 0;
      s.combo = 0;
      s.comboTimer = 0;
      s.minions = [];
      s.missiles = [];
      s.redCircles = [];
      s.redCircleTimer = 0;
      s.lootDrones = [];
      s.droneSpawnTimer = 4.5;
      s.attachments = { optic: false, mag: false, ubgl: false, stock: false };
      s.unlockedWeapons = new Set(Game.WEAPONS.filter((w) => !w.airdropOnly).map((w) => w.id));
      this._buildRadialWheel();
      s.ubglCounter = 0;
      s.enemyProjectiles = [];
      s.reflectedProjectiles = [];
      s.playerProjectiles = [];
      s.beams = [];
      s.particles = [];
      s.floatingTexts = [];
      s.mangaSfx = [];
      s.shotsFired = 0;
      s.shotsHit = 0;
      s.parryCount = 0;
      s.totalDamage = 0;
      s.startTime = performance.now();
      s.summonedStage1 = false;
      s.summonedStage2 = false;

      s.boss = {
        name: customName,
        persona,
        faceImage: faceImg,
        phase: 1,
        hp: persona.maxHp,
        maxHp: persona.maxHp,
        x: this.canvas.width * 0.5,
        y: this.canvas.height * 0.44,
        baseY: this.canvas.height * 0.44,
        vx: 95,
        headRadius: 56,
        hitFlash: 0,
        staggerTimer: 0,
        invulnTimer: 0,
        aiState: 'patrol',
        dashTimer: 0,
        aiActionTimer: 4.5,
        attackTimer: 1.8,
        speechText: persona.attackLabels[0],
        speechTimer: 1.8,
        parts: [
          { id: 'leftWing', short: '飛彈艙', ox: -78, oy: -6, hp: 360, maxHp: 360, hitFlash: 0 },
          { id: 'rightCore', short: '魔導核', ox: 78, oy: -6, hp: 360, maxHp: 360, hitFlash: 0 }
        ]
      };

      document.getElementById('bossNameHud').textContent = `[P1] ${customName}`;
      this._updateAttachmentHud();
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
        // 頓幀 (Hit-Stop) 凍結時間以強化打擊與彈反張力
        if (this.state.hitStopTimer > 0) {
          this.state.hitStopTimer -= dt;
        } else {
          this._update(dt, now);
        }
      }
      this.renderer.render(this.state);
      this._updateHud();

      requestAnimationFrame((t) => this._loop(t));
    }

    /**
     * 隻狼式精準彈反 (Sekiro Deflect)
     */
    _triggerParry() {
      const s = this.state;
      if (!this.running || this.wheelOpen || s.parryCooldownTimer > 0) return;

      s.parryWindowTimer = 0.28;
      s.parryCooldownTimer = 0.42;
      s.parryFlashTimer = 0.22;
      s.parrySuccessFlash = false;

      // 立即檢查是否有進入彈反區的魔法彈幕
      this._checkParryReflect();
    }

    _checkParryReflect() {
      const s = this.state;
      if (s.parryWindowTimer <= 0) return;

      for (let i = s.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = s.enemyProjectiles[i];
        if (ep.z >= 0.55) {
          s.enemyProjectiles.splice(i, 1);
          s.parrySuccessFlash = true;
          s.hitStopTimer = 0.075; // 隻狼經典打鐵頓幀
          s.shake = Math.max(s.shake, 22);
          s.parryCount++;
          s.combo++;
          s.comboTimer = 3.2;
          s.playerSp = Math.min(s.maxPlayerSp, s.playerSp + 22);

          Game.audio.playParryClang();
          this._spawnExplosionParticles(ep.x, ep.y, '#facc15', 22);
          this._addMangaSfx(ep.x, ep.y - 35, 'DEFLECT!! 弾き!!', '#facc15', 30);

          // 將元素魔法彈幕以 2.8 倍威力彈回 Boss
          const boss = s.boss;
          if (boss && boss.hp > 0) {
            s.reflectedProjectiles.push({
              startX: ep.x,
              startY: ep.y,
              x: ep.x,
              y: ep.y,
              targetX: boss.x + s.dodgeOffset * -0.35,
              targetY: boss.y - 30,
              progress: 0,
              damage: Math.round(ep.spell.damage * 14) // 彈反超高懲罰傷害
            });
          }
        }
      }
    }

    _update(dt, now) {
      const s = this.state;

      // 妮姬核心掩體機制：不按開火／蓄力時自動蹲回掩體躲子彈，且掩體隨時間緩慢修復！
      s.inCover = !s.mouseDown && !s.charging && s.coverHp > 0;
      if (s.inCover && s.coverHp < s.maxCoverHp) {
        s.coverHp = Math.min(s.maxCoverHp, s.coverHp + 5.5 * dt);
      }

      if (s.charging && s.currentWeapon.chargeable) {
        const cTime = (s.currentWeapon.chargeTimeMs || 700) / 1000;
        s.chargeRatio = Math.min(1, s.chargeRatio + dt / cTime);
      } else if (s.mouseDown && !s.currentWeapon.chargeable) {
        this._tryFire();
      }

      const spRegen = s.spRegenPerSec + (s.attachments.mag ? 5 : 0);
      s.playerSp = Math.min(s.maxPlayerSp, s.playerSp + spRegen * dt);
      s.dodgeOffset += (s.dodgeTarget - s.dodgeOffset) * Math.min(1, dt * 14);
      s.weaponRecoil = Math.max(0, s.weaponRecoil - dt * 160);
      s.muzzleFlash = Math.max(0, s.muzzleFlash - dt * 10);
      s.shake = Math.max(0, s.shake - dt * 48);
      s.playerHurtFlash = Math.max(0, s.playerHurtFlash - dt * 3);
      s.hitMarkerTimer = Math.max(0, s.hitMarkerTimer - dt);
      s.parryWindowTimer = Math.max(0, s.parryWindowTimer - dt);
      s.parryCooldownTimer = Math.max(0, s.parryCooldownTimer - dt);
      s.parryFlashTimer = Math.max(0, s.parryFlashTimer - dt);

      if (s.comboTimer > 0) {
        s.comboTimer -= dt;
        if (s.comboTimer <= 0) s.combo = 0;
      }

      if (s.parryWindowTimer > 0) {
        this._checkParryReflect();
      }

      // Boss 妮姬級戰術 AI 狀態機
      const boss = s.boss;
      if (boss && boss.hp > 0) {
        const hpRatio = boss.hp / boss.maxHp;
        boss.invulnTimer = Math.max(0, boss.invulnTimer - dt);
        if (boss.parts) {
          for (const pt of boss.parts) pt.hitFlash = Math.max(0, pt.hitFlash - dt * 6);
        }

        if (boss.staggerTimer > 0) {
          boss.staggerTimer -= dt;
        } else {
          const leftAlive = boss.parts && boss.parts[0].hp > 0;
          const rightAlive = boss.parts && boss.parts[1].hp > 0;
          const dashMult = boss.dashTimer > 0 ? 3.2 : 1.0;
          if (boss.dashTimer > 0) boss.dashTimer -= dt;

          const speedMult = (hpRatio < 0.4 ? 1.45 : hpRatio < 0.7 ? 1.2 : 1.0) * dashMult;
          boss.x += boss.vx * speedMult * dt;
          boss.y = boss.baseY + Math.sin(now * 0.0035) * 12;

          const margin = 90 * s.uiScale + 30;
          if (boss.x < margin) {
            boss.x = margin;
            boss.vx = Math.abs(boss.vx);
          } else if (boss.x > this.canvas.width - margin) {
            boss.x = this.canvas.width - margin;
            boss.vx = -Math.abs(boss.vx);
          }

          // 戰術動作循環：高速橫移衝刺 / 齊射攔截飛彈
          boss.aiActionTimer -= dt;
          if (boss.aiActionTimer <= 0) {
            if (leftAlive && Math.random() < 0.55) {
              this._spawnMissileBarrage(boss);
            } else {
              boss.dashTimer = 0.45;
              boss.vx = (Math.random() < 0.5 ? 1 : -1) * Math.abs(boss.vx);
              this._addMangaSfx(boss.x, boss.y - 45, 'シュッ!! 閃現!', '#38bdf8', 22);
            }
            boss.aiActionTimer = 4.6 + Math.random() * 2.0;
          }

          boss.attackTimer -= dt;
          if (boss.attackTimer <= 0 && s.enemyProjectiles.length < 4) {
            this._spawnMagicProjectile(boss.x, boss.y - 25, boss.persona);
            const coreBonus = rightAlive ? 0 : 0.7; // 打爆魔導核減緩施法速度
            boss.attackTimer = (hpRatio < 0.4 ? 2.3 : hpRatio < 0.7 ? 2.5 : 2.2) + coreBonus;
          }
        }

        boss.hitFlash = Math.max(0, boss.hitFlash - dt * 6);
        boss.speechTimer = Math.max(0, boss.speechTimer - dt);

        // 轉階段鎖血無敵 + 紅圈弱點打斷
        if (!s.summonedStage1 && hpRatio <= 0.66) {
          s.summonedStage1 = true;
          boss.phase = 2;
          boss.invulnTimer = 1.1;
          boss.maxHp += 350;
          boss.hp += 350;
          boss.staggerTimer = 0.8;
          s.shake = Math.max(s.shake, 20);
          document.getElementById('bossNameHud').textContent = `[P2・${boss.persona.phaseNames[1]}] ${boss.name}`;
          this._spawnExplosionParticles(boss.x, boss.y, '#f59e0b', 30);
          this._addMangaSfx(boss.x, boss.y - 90, 'PHASE 2 覺醒!!', '#f59e0b', 30);
          this._summonMinions(boss, 2);
          this._spawnRedCircles(2);
        }
        if (!s.summonedStage2 && hpRatio <= 0.34) {
          s.summonedStage2 = true;
          boss.phase = 3;
          boss.invulnTimer = 1.2;
          boss.maxHp += 450;
          boss.hp += 450;
          boss.staggerTimer = 0.9;
          s.shake = Math.max(s.shake, 26);
          Game.audio.intenseMode = true;
          document.getElementById('bossNameHud').textContent = `[P3・${boss.persona.phaseNames[2]}] ${boss.name}`;
          this._spawnExplosionParticles(boss.x, boss.y, '#e11d48', 42);
          this._addMangaSfx(boss.x, boss.y - 95, 'FINAL FORM 魔王降臨!!', '#e11d48', 32);
          this._summonMinions(boss, 2);
          this._spawnRedCircles(3);
        }
      }

      // 妮姬紅圈弱點倒數打斷判定
      if (s.redCircles.length > 0) {
        s.redCircleTimer -= dt;
        for (let i = s.redCircles.length - 1; i >= 0; i--) {
          if (s.redCircles[i].hp <= 0) {
            this._spawnExplosionParticles(s.redCircles[i].x, s.redCircles[i].y, '#ef4444', 18);
            s.redCircles.splice(i, 1);
          }
        }
        if (s.redCircles.length === 0) {
          // 全部紅圈擊破 -> 打斷大招 + Boss 破防！
          if (boss) {
            boss.staggerTimer = 2.0;
            Game.audio.playStagger();
            this._damageBoss(220, boss.x, boss.y - 40, true, '#facc15');
            this._addMangaSfx(boss.x, boss.y - 80, 'INTERRUPTED!! 弱點擊破!!', '#22c55e', 30);
          }
        } else if (s.redCircleTimer <= 0) {
          // 沒打完 -> 貫穿掩體重擊（平衡為 16 HP，不再瞬間蒸發）
          s.redCircles = [];
          s.playerHp = Math.max(0, s.playerHp - 16);
          s.playerHurtFlash = 1;
          s.shake = Math.max(s.shake, 22);
          Game.audio.playExplosion();
          this._addMangaSfx(this.canvas.width * 0.5, this.canvas.height * 0.5, '大招衝擊!! -16 HP', '#e11d48', 28);
          if (s.playerHp <= 0) this._finishGame(false);
        }
      }

      // Boss 齊射飛彈更新
      for (let i = s.missiles.length - 1; i >= 0; i--) {
        const ms = s.missiles[i];
        ms.z += dt * 0.38;
        ms.x += ms.vx * dt;
        ms.y += ms.vy * dt;
        if (ms.z >= 1.0) {
          if (s.inCover && s.coverHp > 0) {
            s.coverHp = Math.max(0, s.coverHp - 9);
            Game.audio.playShieldBlock();
          } else {
            s.playerHp = Math.max(0, s.playerHp - 8);
            s.playerHurtFlash = 0.8;
            Game.audio.playPlayerHurt();
            if (s.playerHp <= 0) this._finishGame(false);
          }
          s.missiles.splice(i, 1);
        }
      }

      // 補給無人機定期出現與高速逃離更新
      s.droneSpawnTimer -= dt;
      if (s.droneSpawnTimer <= 0 && s.lootDrones.length === 0) {
        this._spawnLootDrone();
        s.droneSpawnTimer = 10 + Math.random() * 4;
      }
      for (let i = s.lootDrones.length - 1; i >= 0; i--) {
        const d = s.lootDrones[i];
        d.age += dt;
        d.x += d.vx * dt;
        d.y = d.baseY + Math.sin(d.age * 4.5) * 26;
        d.hitFlash = Math.max(0, d.hitFlash - dt * 6);
        if (d.hp <= 0) {
          this._grantAttachment(d);
          s.lootDrones.splice(i, 1);
        } else if ((d.vx > 0 && d.x > this.canvas.width + 80) || (d.vx < 0 && d.x < -80)) {
          this._addFloatingText(Math.min(this.canvas.width - 70, Math.max(70, d.x)), d.y, '💨 無人機逃走了!', '#a1a1aa', false);
          s.lootDrones.splice(i, 1);
        }
      }

      // 小弟更新
      for (let i = s.minions.length - 1; i >= 0; i--) {
        const m = s.minions[i];
        m.hitFlash = Math.max(0, m.hitFlash - dt * 6);
        m.x += m.vx * dt;
        if (m.x < 60 || m.x > this.canvas.width - 60) m.vx *= -1;
        m.attackTimer -= dt;
        if (m.attackTimer <= 0 && s.enemyProjectiles.length < 4) {
          this._spawnMagicProjectile(m.x, m.y - 10, s.boss.persona, m.quote);
          m.attackTimer = 4.8;
        }
        if (m.hp <= 0) {
          this._spawnExplosionParticles(m.x, m.y, '#fb923c', 18);
          this._addMangaSfx(m.x, m.y - 20, 'バキッ!!', '#fb923c', 24);
          s.minions.splice(i, 1);
        }
      }

      // 勇者鬥惡龍魔法彈幕更新
      for (let i = s.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = s.enemyProjectiles[i];
        ep.z += dt * ep.spell.speed;
        ep.x += ep.vx * dt;
        ep.y += ep.vy * dt;
        if (ep.z >= 1.0) {
          const dodged = Math.abs(s.dodgeOffset) > 45;
          if (dodged) {
            this._addFloatingText(this.canvas.width * 0.5, this.canvas.height * 0.65, '💨 閃避成功!', '#4ade80', false);
          } else if (s.inCover && s.coverHp > 0) {
            s.coverHp = Math.max(0, s.coverHp - ep.spell.damage);
            s.shake = Math.max(s.shake, 6);
            Game.audio.playShieldBlock();
            this._addFloatingText(this.canvas.width * 0.5, this.canvas.height * 0.78, `🧱 掩體抵擋 (-${ep.spell.damage})`, '#d6d3d1', false);
          } else {
            s.playerHp = Math.max(0, s.playerHp - ep.spell.damage);
            s.playerHurtFlash = 1;
            s.combo = 0;
            s.shake = Math.max(s.shake, 14);
            Game.audio.playPlayerHurt();
            if (s.playerHp <= 0) {
              this._finishGame(false);
            }
          }
          s.enemyProjectiles.splice(i, 1);
        }
      }

      // 被彈反回去的強化魔法球
      for (let i = s.reflectedProjectiles.length - 1; i >= 0; i--) {
        const rp = s.reflectedProjectiles[i];
        rp.progress += dt / 0.22;
        rp.x = rp.startX + (rp.targetX - rp.startX) * rp.progress;
        rp.y = rp.startY + (rp.targetY - rp.startY) * rp.progress;
        if (rp.progress >= 1) {
          if (boss && boss.hp > 0) {
            boss.staggerTimer = 1.4;
            Game.audio.playStagger();
            this._damageBoss(rp.damage, boss.x, boss.y - 30, true, '#facc15');
            this._addMangaSfx(boss.x, boss.y - 80, '破防!! CRASH!!', '#facc15', 32);
          }
          s.reflectedProjectiles.splice(i, 1);
        }
      }

      // 我方手榴彈 / RPG 火箭彈
      for (let i = s.playerProjectiles.length - 1; i >= 0; i--) {
        const p = s.playerProjectiles[i];
        p.progress += dt / p.duration;
        p.x = p.startX + (p.targetX - p.startX) * p.progress;
        const arc = p.type === 'grenade' ? -Math.sin(p.progress * Math.PI) * 90 : 0;
        p.y = p.startY + (p.targetY - p.startY) * p.progress + arc;

        if (p.type === 'rpg') {
          s.particles.push({ x: p.x, y: p.y + 10, vx: (Math.random() - 0.5) * 30, vy: 20, size: 6, color: '#94a3b8', life: 0.25, maxLife: 0.25 });
        }
        if (p.progress >= 1) {
          this._triggerExplosion(p.targetX, p.targetY, p.damage, p.aoeRadius);
          s.playerProjectiles.splice(i, 1);
        }
      }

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
      for (let i = s.mangaSfx.length - 1; i >= 0; i--) {
        s.mangaSfx[i].life -= dt;
        if (s.mangaSfx[i].life <= 0) s.mangaSfx.splice(i, 1);
      }
    }

    _releaseChargedFire() {
      const chargeMult = 0.65 + this.state.chargeRatio * 1.15; // 最高 1.8x 蓄力傷害！
      this._tryFire(chargeMult);
    }

    _tryFire(chargeMult = 1) {
      const now = performance.now();
      const s = this.state;
      const w = s.currentWeapon;

      const fireRate = w.fireRateMs * (s.attachments.mag ? 0.75 : 1);
      if (!w.chargeable && now - s.lastFireTime < fireRate) return;
      if (w.spCost > 0 && s.playerSp < w.spCost) {
        Game.audio.playNoEnergy();
        this._addFloatingText(s.mouseX, s.mouseY - 25, '⚡ 技能值不足！', '#facc15', false);
        s.lastFireTime = now;
        return;
      }

      s.lastFireTime = now;
      s.playerSp = Math.max(0, s.playerSp - w.spCost);
      const stockMult = s.attachments.stock ? 0.5 : 1;
      s.weaponRecoil = w.recoil * stockMult;
      s.muzzleFlash = w.id === 'melee' || w.id === 'grenade' ? 0 : 1;
      s.shake = Math.max(s.shake, w.shake * stockMult);
      s.meleeSide = 1 - s.meleeSide;
      s.shotsFired++;

      Game.audio.playWeapon(w.id);

      const muzzleX = this.canvas.width * 0.7;
      const muzzleY = this.canvas.height - 50;

      // 下掛榴彈外掛 (ubgl)：每 4 發免費射出一顆迷你爆破榴彈
      if (s.attachments.ubgl && w.id !== 'grenade' && w.id !== 'rpg' && w.id !== 'melee') {
        s.ubglCounter++;
        if (s.ubglCounter >= 4) {
          s.ubglCounter = 0;
          s.playerProjectiles.push({
            type: 'grenade',
            startX: muzzleX,
            startY: muzzleY,
            x: muzzleX,
            y: muzzleY,
            targetX: s.mouseX,
            targetY: s.mouseY,
            progress: 0,
            duration: 0.34,
            damage: 95,
            aoeRadius: 125
          });
        }
      }

      if (w.id === 'grenade' || w.id === 'rpg' || w.id === 'nuke') {
        s.playerProjectiles.push({
          type: w.id,
          startX: muzzleX,
          startY: muzzleY,
          x: muzzleX,
          y: muzzleY,
          targetX: s.mouseX,
          targetY: s.mouseY,
          progress: 0,
          duration: w.id === 'grenade' ? 0.42 : 0.24,
          damage: Math.round(w.damage * chargeMult),
          aoeRadius: w.aoeRadius
        });
        return;
      }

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

      let anyHit = false;
      let anyCrit = false;

      const spreadMult = (s.attachments.optic ? 0.5 : 1) * (s.attachments.stock ? 0.5 : 1);
      for (let i = 0; i < w.pellets; i++) {
        const hitX = s.mouseX + (Math.random() - 0.5) * w.spread * spreadMult;
        const hitY = s.mouseY + (Math.random() - 0.5) * w.spread * spreadMult;
        const result = this._checkPointHit(hitX, hitY, w, chargeMult);
        if (result.hit) {
          anyHit = true;
          if (result.crit) anyCrit = true;
        }
      }

      if (anyHit) {
        s.shotsHit++;
        s.combo++;
        s.comboTimer = 3.0;
        s.hitMarkerTimer = 0.14;
        s.hitMarkerCrit = anyCrit;
        Game.audio.playHitMarker(anyCrit);
        if (w.spGainOnHit > 0) {
          s.playerSp = Math.min(s.maxPlayerSp, s.playerSp + w.spGainOnHit);
        }
      }
    }

    _checkPointHit(hx, hy, weapon, chargeMult = 1) {
      const s = this.state;
      const sc = s.uiScale;
      let hit = false;
      let crit = false;

      // 0. 妮姬紅圈弱點判定 (優先)
      for (const rc of s.redCircles) {
        if (Math.hypot(hx - rc.x, hy - rc.y) <= rc.radius * sc + 12) {
          const dmg = Math.round(weapon.damage * chargeMult);
          rc.hp -= dmg;
          this._spawnExplosionParticles(hx, hy, '#ef4444', 10);
          this._addFloatingText(hx, hy - 14, `🎯 -${dmg}`, '#fca5a5', true);
          return { hit: true, crit: true };
        }
      }

      // 0.5 空中攔截 Boss 齊射飛彈
      for (let i = s.missiles.length - 1; i >= 0; i--) {
        const ms = s.missiles[i];
        if (Math.hypot(hx - ms.x, hy - ms.y) < 38 * sc + 12) {
          this._spawnExplosionParticles(ms.x, ms.y, '#f97316', 12);
          this._addFloatingText(ms.x, ms.y, '💥 攔截飛彈!', '#4ade80', false);
          s.missiles.splice(i, 1);
          return { hit: true, crit: false };
        }
      }

      // 1. 武器打掉勇者鬥惡龍魔法球
      for (let i = s.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = s.enemyProjectiles[i];
        if (Math.hypot(hx - ep.x, hy - ep.y) < 55 * sc + 14) {
          this._spawnExplosionParticles(ep.x, ep.y, ep.spell.midColor, 14);
          this._addFloatingText(ep.x, ep.y, '💥 擊破魔法!', '#4ade80', false);
          s.enemyProjectiles.splice(i, 1);
          return { hit: true, crit: false };
        }
      }

      // 1.5 檢查是否擊中逃跑的補給無人機
      for (const d of s.lootDrones) {
        if (Math.hypot(hx - d.x, hy - d.y) < 42 * sc + 10) {
          const dmg = Math.round(weapon.damage);
          d.hp -= dmg;
          d.hitFlash = 1;
          this._spawnExplosionParticles(hx, hy, '#facc15', 8);
          this._addFloatingText(hx, hy - 18, `-${dmg}`, '#fef08a', false);
          return { hit: true, crit: false };
        }
      }

      // 2. 小弟判定
      for (const m of s.minions) {
        if (Math.abs(hx - m.x) < 36 * sc && Math.abs(hy - m.y) < 65 * sc) {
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

      // 3. 主 Boss 部位破壞 & 本體判定
      const boss = s.boss;
      if (boss && boss.hp > 0) {
        const bx = boss.x + s.dodgeOffset * -0.35;
        if (boss.parts) {
          for (const pt of boss.parts) {
            if (pt.hp <= 0) continue;
            const px = bx + pt.ox * sc;
            const py = boss.y + pt.oy * sc;
            if (Math.abs(hx - px) < 28 * sc && Math.abs(hy - py) < 22 * sc) {
              const dmg = Math.round(weapon.damage * chargeMult);
              pt.hp -= dmg;
              pt.hitFlash = 1;
              this._spawnExplosionParticles(px, py, '#f59e0b', 8);
              this._addFloatingText(px, py - 16, `-${dmg}`, '#fbbf24', false);
              if (pt.hp <= 0) {
                boss.staggerTimer = 1.6;
                s.playerHp = Math.min(s.maxPlayerHp, s.playerHp + 20);
                s.coverHp = Math.min(s.maxCoverHp, s.coverHp + 30);
                Game.audio.playStagger();
                this._damageBoss(220, px, py, true, '#facc15');
                this._addMangaSfx(px, py - 35, `PART BREAK!! ${pt.short}破壞!`, '#facc15', 28);
              }
              return { hit: true, crit: true };
            }
          }
        }
        const headCenterY = boss.y - 44 * sc;
        const distHead = Math.hypot(hx - bx, hy - headCenterY);
        const inBody = Math.abs(hx - bx) < 62 * sc && hy > boss.y + 15 * sc && hy < boss.y + 140 * sc;

        if (distHead <= boss.headRadius * sc) {
          const critMult = s.attachments.optic ? 2.15 : 1.65;
          const dmg = Math.round(weapon.damage * critMult * chargeMult);
          this._damageBoss(dmg, hx, hy, true, weapon.color);
          if (weapon.id === 'melee') this._addMangaSfx(hx, hy - 35, '啪!! SLAP!!', '#fde047', 26);
          hit = true;
          crit = true;
        } else if (inBody) {
          const dmg = Math.round(weapon.damage * chargeMult);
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
      s.hitStopTimer = 0.04;
      this._spawnExplosionParticles(cx, cy, '#f97316', 36);
      this._spawnExplosionParticles(cx, cy, '#facc15', 22);
      this._addMangaSfx(cx, cy - 30, 'ドゴォォン!!', '#f97316', 32);

      for (let i = s.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = s.enemyProjectiles[i];
        if (Math.hypot(ep.x - cx, ep.y - cy) <= radius) {
          s.enemyProjectiles.splice(i, 1);
        }
      }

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

      const boss = s.boss;
      if (boss && boss.hp > 0) {
        const bx = boss.x + s.dodgeOffset * -0.35;
        const d = Math.hypot(bx - cx, boss.y - cy);
        if (d <= radius + 50) {
          const dmg = Math.round(baseDmg * Math.max(0.45, 1 - d / (radius * 2)));
          this._damageBoss(dmg, bx, boss.y - 40, true, '#ef4444');
          s.shotsHit++;
          s.combo++;
          s.comboTimer = 3.0;
          s.hitMarkerTimer = 0.2;
          s.hitMarkerCrit = true;
        }
      }
    }

    _damageBoss(dmg, x, y, isCrit, color) {
      const s = this.state;
      const boss = s.boss;
      if (boss.invulnTimer > 0) {
        this._addFloatingText(x, y - 16, '🛡️ 變身無敵!', '#fef08a', false);
        return;
      }
      const finalDmg = s.minions.length > 0 ? Math.round(dmg * 0.65) : dmg;
      boss.hp = Math.max(0, boss.hp - finalDmg);
      boss.hitFlash = 1;
      s.totalDamage += finalDmg;
      this._spawnExplosionParticles(x, y, color, isCrit ? 12 : 7);
      this._addFloatingText(x, y - 16, isCrit ? `💥 暴擊 -${finalDmg}!` : `-${finalDmg}`, isCrit ? '#facc15' : '#ffffff', isCrit);

      if (Math.random() < 0.26 && boss.speechTimer <= 0) {
        const quotes = boss.persona.hitQuotes;
        boss.speechText = quotes[Math.floor(Math.random() * quotes.length)];
        boss.speechTimer = 1.6;
      }

      if (boss.hp <= 0) {
        this._spawnExplosionParticles(boss.x, boss.y, '#facc15', 45);
        this._addMangaSfx(boss.x, boss.y - 60, 'K.O.!! 完勝!!', '#facc15', 38);
        Game.audio.playKO();
        setTimeout(() => this._finishGame(true), 1000);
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
          x: 90 + ((this.canvas.width - 180) / (count + 1)) * (i + 1),
          y: boss.baseY + 70 * this.state.uiScale,
          vx: (i % 2 === 0 ? 1 : -1) * (50 + Math.random() * 40),
          hitFlash: 0,
          attackTimer: 1.5 + i * 0.8
        });
      }
    }

    _spawnMagicProjectile(sx, sy, persona, customLabel) {
      Game.audio.playMagicCast();
      const phase = this.state.boss ? (this.state.boss.phase || 1) : 1;
      const tierSpells = Game.MAGIC_TIERS[phase] || Game.MAGIC_TIERS[1];
      const count = customLabel ? 1 : phase; // 二階 2 連發、三階 3 連發元素魔法！
      const labels = persona.attackLabels;

      for (let i = 0; i < count; i++) {
        const spell = tierSpells[Math.floor(Math.random() * tierSpells.length)];
        const label = customLabel || labels[Math.floor(Math.random() * labels.length)];
        const spreadX = (i - (count - 1) / 2) * 145;
        const tx = this.canvas.width * 0.5 + spreadX + (Math.random() - 0.5) * 60;
        const ty = this.canvas.height * 0.72;
        this.state.enemyProjectiles.push({
          x: sx + spreadX * 0.25,
          y: sy,
          vx: (tx - sx) * spell.speed,
          vy: (ty - sy) * spell.speed,
          z: 0,
          spell,
          label
        });
        if (i === 0) this._addMangaSfx(sx + 25, sy - 30, spell.sfxText, spell.midColor, 20 + phase * 3);
      }
    }

    _spawnRedCircles(count) {
      const boss = this.state.boss;
      if (!boss) return;
      this.state.redCircles = [];
      this.state.redCircleTimer = 6.0;
      Game.audio.playSummonAlert();
      this._addFloatingText(this.canvas.width * 0.5, 130, '⚠️ 擊破紅圈打斷大招！', '#ef4444', true);
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
        this.state.redCircles.push({
          x: boss.x + Math.cos(ang) * 90,
          y: boss.y - 25 + Math.sin(ang) * 70,
          radius: 34,
          hp: 90,
          maxHp: 90
        });
      }
    }

    _spawnMissileBarrage(boss) {
      this._addMangaSfx(boss.x, boss.y - 60, '飛彈齊射!!', '#f97316', 24);
      for (let i = 0; i < 4; i++) {
        const sx = boss.x - 65 * this.state.uiScale;
        const sy = boss.y - 10;
        const tx = this.canvas.width * (0.2 + i * 0.2);
        const ty = this.canvas.height * 0.82;
        this.state.missiles.push({
          x: sx,
          y: sy,
          vx: (tx - sx) * 0.38,
          vy: (ty - sy) * 0.38,
          z: 0
        });
      }
    }

    _spawnLootDrone() {
      const fromLeft = Math.random() < 0.5;
      const lockedWeapons = Game.WEAPONS.filter((w) => w.airdropOnly && !this.state.unlockedWeapons.has(w.id));
      const missingAtts = Game.ATTACHMENTS.filter((a) => !this.state.attachments[a.id]);

      let loot = null;
      let lootWeapon = null;
      if (lockedWeapons.length > 0 && (Math.random() < 0.6 || missingAtts.length === 0)) {
        lootWeapon = lockedWeapons[Math.floor(Math.random() * lockedWeapons.length)];
        loot = { id: lootWeapon.id, short: `🆕 ${lootWeapon.shortName}`, color: '#facc15', desc: lootWeapon.desc };
      } else {
        const pool = missingAtts.length > 0 ? missingAtts : Game.ATTACHMENTS;
        loot = pool[Math.floor(Math.random() * pool.length)];
      }

      const speed = (135 + Math.random() * 45) * (this.canvas.width / 900 + 0.35);
      this.state.lootDrones.push({
        x: fromLeft ? -45 : this.canvas.width + 45,
        baseY: this.canvas.height * (0.18 + Math.random() * 0.14),
        y: this.canvas.height * 0.22,
        vx: fromLeft ? speed : -speed,
        hp: 80,
        maxHp: 80,
        age: 0,
        hitFlash: 0,
        loot,
        lootWeapon
      });
      this._addFloatingText(this.canvas.width * 0.5, 95, `空投無人機出現！打掉搶【${loot.short}】!`, '#facc15', true);
    }

    _grantAttachment(drone) {
      const s = this.state;
      Game.audio.playLootPickup();
      this._spawnExplosionParticles(drone.x, drone.y, drone.loot.color, 28);
      // 擊毀無人機額外回復玩家 HP 與掩體
      s.playerHp = Math.min(s.maxPlayerHp, s.playerHp + 20);
      s.coverHp = Math.min(s.maxCoverHp, s.coverHp + 30);

      if (drone.lootWeapon) {
        s.unlockedWeapons.add(drone.lootWeapon.id);
        this._buildRadialWheel();
        this.selectWeapon(drone.lootWeapon.slot); // 自動為您切換上剛搶到的空投新武器！
        this._addMangaSfx(drone.x, drone.y, `解鎖並裝備 ${drone.lootWeapon.shortName}!!`, '#facc15', 26);
        this._addFloatingText(drone.x, drone.y + 24, 'HP+20 / 掩體+30', '#4ade80', true);
      } else if (!s.attachments[drone.loot.id]) {
        s.attachments[drone.loot.id] = true;
        this._addMangaSfx(drone.x, drone.y, `獲得 ${drone.loot.short}!!`, drone.loot.color, 26);
        this._addFloatingText(drone.x, drone.y + 24, drone.loot.desc, '#ffffff', true);
        this._updateAttachmentHud();
      } else {
        s.playerSp = Math.min(s.maxPlayerSp, s.playerSp + 45);
        this._addMangaSfx(drone.x, drone.y, '全能補給 +20HP / +45SP!', '#22c55e', 24);
      }
    }

    _updateAttachmentHud() {
      const wrap = document.getElementById('attachmentBadges');
      if (!wrap) return;
      wrap.innerHTML = '';
      Game.ATTACHMENTS.forEach((a) => {
        if (this.state.attachments[a.id]) {
          const span = document.createElement('span');
          span.className = 'att-badge';
          span.style.borderColor = a.color;
          span.textContent = a.short;
          span.title = a.desc;
          wrap.appendChild(span);
        }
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
      this.state.floatingTexts.push({ x, y, vy: -55, text, color, isCrit, life: 0.8, maxLife: 0.8 });
    }

    _addMangaSfx(x, y, text, color, size) {
      this.state.mangaSfx.push({
        x,
        y,
        text,
        color,
        size: size || 24,
        angle: (Math.random() - 0.5) * 0.35,
        life: 0.65,
        maxLife: 0.65
      });
    }

    _updateHud() {
      const s = this.state;
      document.getElementById('playerHpFill').style.width = `${(s.playerHp / s.maxPlayerHp) * 100}%`;
      document.getElementById('playerHpText').textContent = `${Math.ceil(s.playerHp)}`;
      document.getElementById('coverHpFill').style.width = `${(s.coverHp / s.maxCoverHp) * 100}%`;
      document.getElementById('coverHpText').textContent = s.inCover ? `🛡️ ${Math.ceil(s.coverHp)}` : `${Math.ceil(s.coverHp)}`;
      document.getElementById('playerSpFill').style.width = `${(s.playerSp / s.maxPlayerSp) * 100}%`;
      document.getElementById('playerSpText').textContent = `${Math.floor(s.playerSp)}`;

      const comboBadge = document.getElementById('comboBadge');
      if (s.combo >= 2) {
        comboBadge.textContent = `${s.combo} COMBO!`;
        comboBadge.classList.remove('hidden');
      } else {
        comboBadge.classList.add('hidden');
      }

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

      document.getElementById('resultTitle').textContent = victory ? '🎉 大獲全勝！壓力徹底釋放！' : '😵 體力不支！被魔法彈幕淹沒了';
      document.getElementById('resultStats').innerHTML = `
        <div>🎯 造成總傷害：<strong>${this.state.totalDamage}</strong></div>
        <div>⚔️ 隻狼完美彈反次數：<strong>${this.state.parryCount} 次</strong></div>
        <div>⏱️ 戰鬥耗時：<strong>${elapsed} 秒</strong> ｜ 命中率：<strong>${acc}%</strong></div>
      `;
      document.getElementById('resultModal').classList.remove('hidden');
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    Game.instance = new StressBusterGame();
    if (new URLSearchParams(global.location.search).get('autostart') === '1') {
      Game.instance.startGame();
    }
  });
})(window);
