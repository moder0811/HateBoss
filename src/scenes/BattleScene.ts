import Phaser from 'phaser';
import { SoundEngine } from '../audio/SoundEngine';
import { PERSONAS, PersonaId } from '../data/personas';
import { DISPOSABLE_ORDNANCE, getWeaponSvgHtml, WEAPONS, WeaponDef } from '../data/weapons';
import {
  getDamageMult,
  getMaxCoverHp,
  getSpRegenRate,
  getUpgradeCost,
  loadSave,
  persistSave,
  recordBattleRewards,
  SaveData,
  WEAPON_UNLOCK_COSTS,
} from '../data/saveStore';
import { BossEntity } from '../entities/BossEntity';

interface MagicSpellTheme {
  label: string;
  textureKey: string;
  tint: number;
  textColor: string;
  damage: number;
}

const WORKPLACE_SPELLS: MagicSpellTheme[] = [
  { label: '🔥 炎上・急件火球!!', textureKey: 'vfx_fire_orb', tint: 0xffffff, textColor: '#fb923c', damage: 15 },
  { label: '⚡ 雷擊・凌晨三點OnCall!!', textureKey: 'vfx_lightning_orb', tint: 0xffffff, textColor: '#38bdf8', damage: 16 },
  { label: '❄️ 冰封・年終凍薪咒!!', textureKey: 'vfx_lightning_orb', tint: 0x67e8f9, textColor: '#22d3ee', damage: 14 },
  { label: '💀 絕望・無薪責任制!!', textureKey: 'vfx_fire_orb', tint: 0xd946ef, textColor: '#c084fc', damage: 18 },
];

interface IncomingProjectile {
  kind: 'magic' | 'missile' | 'heavyPierce';
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  speedZ: number;
  damage: number;
  hp: number;
  parryable: boolean;
  piercesCover: boolean;
  drainSp: boolean;
  homing?: boolean;
  gfx: Phaser.GameObjects.Container;
  vfxSprite?: Phaser.GameObjects.Image;
  parryHint?: Phaser.GameObjects.Text;
  trailColor?: number;
}

interface RedCircleWeakpoint {
  kind: 'red' | 'white';
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  gfx: Phaser.GameObjects.Container;
  outerArc: Phaser.GameObjects.Graphics;
  timerArc: Phaser.GameObjects.Graphics;
}

interface MinionUnit {
  x: number;
  y: number;
  baseY: number;
  vx: number;
  hp: number;
  maxHp: number;
  attackTimer: number;
  castWindup: number;
  isDecoy: boolean;
  sprite: Phaser.GameObjects.Image;
  hpFill: Phaser.GameObjects.Rectangle;
}

/**
 * 商業級 2D 垂直切片主戰鬥場景 (Phaser 3 WebGL + 真實精靈貼圖 + 5 大 Boss)
 */
export class BattleScene extends Phaser.Scene {
  public readonly audio = new SoundEngine();

  private boss!: BossEntity;
  private selectedPersonaId: PersonaId = 'boss';
  private bossName = '陳總 / 慣老闆';
  private customFaceDataUrl: string | null = null;
  private started = false;
  private paused = false;
  private wheelOpen = false;

  private playerHp = 150;
  private readonly maxPlayerHp = 150;
  private coverHp = 150;
  private maxCoverHp = 150;
  private saveData: SaveData = loadSave();
  private storyBonusSp = 0;
  private storyBonusRpg = 0;
  private playerSp = 100;
  private readonly maxPlayerSp = 100;
  private inCover = true;
  private coverHoldTime = 0;

  private dodgeOffset = 0;
  private dodgeIframeTimer = 0;
  private dodgeCooldown = 0;

  private currentWeapon: WeaponDef = WEAPONS[1];
  private magAmmo: Record<string, number> = {};
  private reloadTimer = 0;
  private isReloading = false;
  private mudraOpen = false;
  private mudraStep = 0;
  private readonly mudraSeq = ['臨', '兵', '鬥'];
  private sealedWeaponId: string | null = null;
  private sealTimer = 0;
  private fireCooldown = 0;
  private pointerDown = false;
  private aimX = 640;
  private aimY = 300;
  private meleeSide = 0;

  private parryWindow = 0;
  private shieldWindow = 0;
  private parryCooldown = 0;
  private hitStopTimer = 0;

  private projectiles: IncomingProjectile[] = [];
  private redCircles: RedCircleWeakpoint[] = [];
  private redCircleTimer = 0;
  private minions: MinionUnit[] = [];

  private bgImage: Phaser.GameObjects.Image | null = null;
  private bgFallbackRect: Phaser.GameObjects.Rectangle | null = null;
  private gridGfx!: Phaser.GameObjects.Graphics;
  private ambientGfx!: Phaser.GameObjects.Graphics;
  private ambientMotes: Array<{ x: number; y: number; r: number; speed: number; phase: number }> = [];
  private coverOverlay!: Phaser.GameObjects.Rectangle;
  private vignetteGfx!: Phaser.GameObjects.Graphics;
  private weaponGfx!: Phaser.GameObjects.Container;
  private leftFistGfx!: Phaser.GameObjects.Container;
  private rightFistGfx!: Phaser.GameObjects.Container;
  private muzzleFlashGfx!: Phaser.GameObjects.Arc;
  private crosshairGfx!: Phaser.GameObjects.Graphics;
  private weaponRecoil = 0;
  private weaponFlashTimer = 0;

  private totalDamage = 0;
  private parryCount = 0;
  private battleElapsedSec = 0;
  private bannerTimer = 0;
  private coverBrokenAlerted = false;
  private ordnanceCharges = DISPOSABLE_ORDNANCE.initialCharges;
  private battleToken = 0;
  private activeFaceKey: string | null = null;
  private domBound = false;
  private sceneReady = false;
  private pendingBossName: string | null = null;

  constructor() {
    super({ key: 'BattleScene' });
  }

  public preload(): void {
    // 立即初始化首頁頭像與按鈕事件，避免等 20 張戰場貼圖下載完才顯示首頁互動
    this.bindDomControls();
    this.updateFacePreview();

    this.load.image('bg_battlefield', 'assets/bg_battlefield.jpg');
    this.load.image('bg_ceo', 'assets/bg_ceo.jpg');
    this.load.image('bg_hr', 'assets/bg_hr.jpg');
    this.load.image('bg_colleague', 'assets/bg_colleague.jpg');
    this.load.image('bg_girlfriend', 'assets/bg_girlfriend.jpg');
    this.load.image('boss_mecha', 'assets/boss_mecha_body.png');
    this.load.image('boss_mecha_torso', 'assets/boss_mecha_torso.png');
    this.load.image('boss_mecha_arm_l', 'assets/boss_mecha_arm_l.png');
    this.load.image('boss_mecha_arm_r', 'assets/boss_mecha_arm_r.png');
    this.load.image('boss_head_idle', 'assets/boss_head_idle.png');
    this.load.image('boss_head_hit', 'assets/boss_head_hit.png');
    this.load.image('boss_head_angry', 'assets/boss_head_angry.png');
    this.load.image('boss_ceo', 'assets/boss_ceo_body.png');
    this.load.image('boss_ceo_torso', 'assets/boss_ceo_torso.png');
    this.load.image('boss_ceo_arm_l', 'assets/boss_ceo_arm_l.png');
    this.load.image('boss_ceo_arm_r', 'assets/boss_ceo_arm_r.png');
    this.load.image('ceo_head_idle', 'assets/ceo_head_idle.png');
    this.load.image('ceo_head_hit', 'assets/ceo_head_hit.png');
    this.load.image('ceo_head_angry', 'assets/ceo_head_angry.png');
    this.load.image('boss_hr', 'assets/boss_hr_body.png');
    this.load.image('boss_hr_torso', 'assets/boss_hr_torso.png');
    this.load.image('boss_hr_arm_l', 'assets/boss_hr_arm_l.png');
    this.load.image('boss_hr_arm_r', 'assets/boss_hr_arm_r.png');
    this.load.image('hr_head_idle', 'assets/hr_head_idle.png');
    this.load.image('hr_head_hit', 'assets/hr_head_hit.png');
    this.load.image('hr_head_angry', 'assets/hr_head_angry.png');
    this.load.image('boss_colleague', 'assets/boss_colleague_body.png');
    this.load.image('boss_colleague_torso', 'assets/boss_colleague_torso.png');
    this.load.image('boss_colleague_arm_l', 'assets/boss_colleague_arm_l.png');
    this.load.image('boss_colleague_arm_r', 'assets/boss_colleague_arm_r.png');
    this.load.image('colleague_head_idle', 'assets/colleague_head_idle.png');
    this.load.image('colleague_head_hit', 'assets/colleague_head_hit.png');
    this.load.image('colleague_head_angry', 'assets/colleague_head_angry.png');
    this.load.image('boss_girlfriend', 'assets/boss_girlfriend_body.png');
    this.load.image('boss_girlfriend_torso', 'assets/boss_girlfriend_torso.png');
    this.load.image('boss_girlfriend_arm_l', 'assets/boss_girlfriend_arm_l.png');
    this.load.image('boss_girlfriend_arm_r', 'assets/boss_girlfriend_arm_r.png');
    this.load.image('gf_head_idle', 'assets/gf_head_idle.png');
    this.load.image('gf_head_hit', 'assets/gf_head_hit.png');
    this.load.image('gf_head_angry', 'assets/gf_head_angry.png');
    this.load.image('boss_blue_camp', 'assets/boss_blue_camp.png');
    this.load.image('boss_green_camp', 'assets/boss_green_camp.png');
    this.load.image('minion_boss', 'assets/minion_boss.png');
    this.load.image('minion_ceo', 'assets/minion_ceo.png');
    this.load.image('minion_hr', 'assets/minion_hr.png');
    this.load.image('minion_colleague', 'assets/minion_colleague.png');
    this.load.image('minion_girlfriend', 'assets/minion_girlfriend.png');

    // 真實生成去背遊戲精靈貼圖
    this.load.image('vfx_fire_orb', 'assets/generated/vfx_fire_orb.png');
    this.load.image('vfx_lightning_orb', 'assets/generated/vfx_lightning_orb.png');
    this.load.image('vfx_heavy_slash', 'assets/generated/vfx_heavy_slash.png');
    this.load.image('vfx_missile', 'assets/generated/vfx_missile.png');
    this.load.image('fp_pistol', 'assets/generated/fp_pistol.png');
    this.load.image('fp_rifle', 'assets/generated/fp_rifle.png');
    this.load.image('fp_shotgun', 'assets/generated/fp_shotgun.png');
    this.load.image('part_missile_pod', 'assets/generated/part_missile_pod.png');
    this.load.image('part_arcane_core', 'assets/generated/part_arcane_core.png');

    // 天師鬥殭屍：荒廢義莊與年輕殭屍專屬素材
    this.load.image('bg_yizhuang', 'assets/bg_yizhuang.jpg');
    this.load.image('boss_jiangshi_young_torso', 'assets/boss_jiangshi_young_torso.png');
    this.load.image('boss_jiangshi_young_arm_l', 'assets/boss_jiangshi_young_arm_l.png');
    this.load.image('boss_jiangshi_young_arm_r', 'assets/boss_jiangshi_young_arm_r.png');
    this.load.image('jiangshi_head_idle', 'assets/jiangshi_head_idle.png');
    this.load.image('jiangshi_head_hit', 'assets/jiangshi_head_hit.png');
    this.load.image('jiangshi_head_angry', 'assets/jiangshi_head_angry.png');
    this.load.image('minion_jiangshi', 'assets/minion_jiangshi.png');
    this.load.image('part_jiangshi_talisman', 'assets/generated/part_jiangshi_talisman.png');
    this.load.image('part_jiangshi_armor', 'assets/generated/part_jiangshi_armor.png');
    this.load.image('vfx_ghost_fire', 'assets/generated/vfx_ghost_fire.png');
    this.load.image('fp_peach_sword', 'assets/generated/fp_peach_sword.png');
  }

  public create(): void {
    const { width, height } = this.scale;
    this.aimX = width / 2;
    this.aimY = height * 0.36;

    if (this.textures.exists('bg_battlefield')) {
      this.bgImage = this.add.image(width / 2, height / 2, 'bg_battlefield');
      const scale = Math.max(width / this.bgImage.width, height / this.bgImage.height);
      this.bgImage.setScale(scale).setAlpha(0.76);
    } else {
      this.bgFallbackRect = this.add.rectangle(width / 2, height / 2, width, height, 0x111827);
    }

    this.gridGfx = this.add.graphics();
    this.redrawGrid(width, height);
    this.ambientGfx = this.add.graphics().setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
    this.ambientMotes = Array.from({ length: 26 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.4 + (i % 4) * 0.75,
      speed: 14 + (i % 5) * 8,
      phase: i * 0.7,
    }));

    this.coverOverlay = this.add.rectangle(width / 2, height - 46, width + 140, 108, 0x18181b, 0.9).setDepth(20);
    this.coverOverlay.setStrokeStyle(3, 0x38bdf8, 0.6);

    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      this.handleViewportResize(gameSize.width, gameSize.height);
    });

    // 螢幕邊緣情境暗角（低血量紅閃／掩體藍光）
    this.vignetteGfx = this.add.graphics().setDepth(28);

    this.weaponGfx = this.add.container(width * 0.72, height - 30).setDepth(25);
    this.leftFistGfx = this.add.container(width * 0.28, height - 30).setDepth(25);
    this.rightFistGfx = this.add.container(width * 0.72, height - 30).setDepth(25);
    this.muzzleFlashGfx = this.add.circle(0, -138, 22, 0xfde047, 0).setDepth(26);
    this.rebuildFirstPersonRig();

    this.crosshairGfx = this.add.graphics().setDepth(32);

    this.buildRadialWheel();
    this.bindInputs();
    this.bindDomControls();
    this.updateFacePreview();
    this.sceneReady = true;

    const deployBtn = document.getElementById('deployBtn') as HTMLButtonElement | null;
    if (deployBtn) {
      deployBtn.disabled = false;
      deployBtn.textContent = '拔槍開戰 / DEPLOY';
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.started && !this.paused) {
        this.togglePause(true);
      }
    });

    if (this.pendingBossName !== null) {
      const name = this.pendingBossName;
      this.pendingBossName = null;
      this.startBattle(name);
    }
  }

  /**
   * 精細繪製 5 位 Boss 專屬預設頭型（含機甲面罩、異形複眼、眼鏡、髮型與立體光影）
   */
  private createPresetFacePreviewUrl(personaId: PersonaId): string {
    const c = document.createElement('canvas');
    c.width = 180;
    c.height = 180;
    const ctx = c.getContext('2d')!;
    const cx = 90;
    const cy = 90;

    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    if (personaId === 'boss') {
      // 慣老闆：重裝機甲霸王頭盔＋發光紅外線掃描眼罩
      const grad = ctx.createRadialGradient(cx, cy - 20, 14, cx, cy, 88);
      grad.addColorStop(0, '#475569');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 180, 180);

      // 機甲頭盔天線與裝甲縫
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - 8, 8, 16, 26);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.strokeRect(32, 34, 116, 110);

      // 猩紅機甲護目鏡
      ctx.fillStyle = '#09090b';
      ctx.fillRect(36, 68, 108, 30);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(46, 76, 36, 14);
      ctx.fillRect(98, 76, 36, 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(58, 80, 12, 6);
      ctx.fillRect(110, 80, 12, 6);

      // 機械呼吸器面罩
      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 114, 72, 36);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      for (let x = 66; x <= 114; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, 118);
        ctx.lineTo(x, 146);
        ctx.stroke();
      }
    } else if (personaId === 'colleague') {
      // 小報告同事：多眼紫色異形蜘蛛怪頭型＋尖牙裂嘴
      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 88);
      grad.addColorStop(0, '#7e22ce');
      grad.addColorStop(1, '#2e1065');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 180, 180);

      // 四顆發光異形複眼
      const eyes = [
        [56, 74, 14],
        [124, 74, 14],
        [74, 52, 9],
        [106, 52, 9],
      ];
      for (const [ex, ey, er] of eyes) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(ex, ey, er, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(ex, ey, er * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      // 邪惡鋸齒嘴
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(cx, 122, 36, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      for (let x = 62; x <= 114; x += 13) {
        ctx.beginPath();
        ctx.moveTo(x, 122);
        ctx.lineTo(x + 6, 136);
        ctx.lineTo(x + 12, 122);
        ctx.fill();
      }
    } else {
      // CEO / HR / 女友：高對比立體人像＋專屬髮型、眼鏡與表情
      const skinGrad = ctx.createRadialGradient(cx - 10, cy - 10, 15, cx, cy, 85);
      skinGrad.addColorStop(0, '#fef3c7');
      skinGrad.addColorStop(1, '#f59e0b');
      ctx.fillStyle = skinGrad;
      ctx.fillRect(0, 0, 180, 180);

      // 髮型
      // 髮型（含綠營爆炸頭與藍營俐落旁分）
      if (personaId === 'green_camp') {
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(cx, 44, 62, 0, Math.PI * 2);
        ctx.arc(46, 56, 30, 0, Math.PI * 2);
        ctx.arc(134, 56, 30, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle =
          personaId === 'ceo' ? '#52525b' : personaId === 'hr' ? '#4c0519' : personaId === 'blue_camp' ? '#0f172a' : '#be185d';
        ctx.beginPath();
        ctx.arc(cx, 54, 78, Math.PI, 0);
        ctx.fill();
      }

      // 眉毛＋犀利雙眼
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(46, 68);
      ctx.lineTo(76, 78);
      ctx.moveTo(134, 68);
      ctx.lineTo(104, 78);
      ctx.stroke();

      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(62, 86, 8, 0, Math.PI * 2);
      ctx.arc(118, 86, 8, 0, Math.PI * 2);
      ctx.fill();

      // CEO 金色單片眼鏡 / HR 或綠營方框眼鏡
      if (personaId === 'ceo') {
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(118, 86, 19, 0, Math.PI * 2);
        ctx.stroke();
      } else if (personaId === 'hr' || personaId === 'green_camp') {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(42, 72, 38, 26);
        ctx.strokeRect(100, 72, 38, 26);
        ctx.beginPath();
        ctx.moveTo(80, 84);
        ctx.lineTo(100, 84);
        ctx.stroke();
      }

      // 嘴型（傲嬌嘟嘴 / 奸笑）
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      if (personaId === 'girlfriend') {
        ctx.arc(cx, 134, 16, Math.PI * 1.15, Math.PI * 1.85);
      } else {
        ctx.moveTo(64, 128);
        ctx.quadraticCurveTo(cx, 144, 118, 122);
      }
      ctx.stroke();
    }

    return c.toDataURL('image/png');
  }

  private updateFacePreview(): void {
    const imgEl = document.getElementById('facePreview') as HTMLImageElement | null;
    const uploadRow = document.getElementById('uploadRow');
    const fixedHint = document.getElementById('fixedAvatarHint');
    if (this.selectedPersonaId === ('ghost_bride' as PersonaId)) {
      uploadRow?.classList.add('hidden');
      fixedHint?.classList.remove('hidden');
      if (fixedHint) fixedHint.textContent = '特別對決｜無掩體 165ms 彈反・五行結印';
      if (imgEl) imgEl.src = 'ghost-bride/art/ghost-bride.webp';
      return;
    }
    const persona = PERSONAS[this.selectedPersonaId];
    const isLocked = Boolean(persona.hasFullBodyArt);

    uploadRow?.classList.toggle('hidden', isLocked);
    fixedHint?.classList.toggle('hidden', !isLocked);
    if (fixedHint) fixedHint.textContent = '固定立繪角色・不開放換臉';

    if (!imgEl) return;
    if (isLocked) {
      imgEl.src = this.selectedPersonaId === 'blue_camp' ? 'assets/avatar_blue_camp.png' : 'assets/avatar_green_camp.png';
      return;
    }
    if (persona.puppet && !this.customFaceDataUrl) {
      imgEl.src = `assets/${persona.puppet.headIdleTexture}.png`;
      return;
    }
    imgEl.src = this.customFaceDataUrl || this.createPresetFacePreviewUrl(this.selectedPersonaId);
  }

  public startBattle(bossName: string): void {
    const persona = PERSONAS[this.selectedPersonaId];
    this.bossName = bossName.trim() || persona.defaultName;
    this.audio.init();
    this.tweens.killAll();
    this.tweens.resumeAll();
    this.clearEntities();
    if (this.boss) this.boss.root.destroy();

    const token = ++this.battleToken;
    const { width, height } = this.scale;
    if (this.bgImage) {
      const bgKey = this.textures.exists(persona.bgTexture) ? persona.bgTexture : 'bg_battlefield';
      this.bgImage.setTexture(bgKey);
      this.bgImage.setPosition(width / 2, height / 2);
      this.bgImage.setScale(Math.max(width / this.bgImage.width, height / this.bgImage.height));
    }
    this.playerHp = this.maxPlayerHp;
    this.maxCoverHp = getMaxCoverHp(this.saveData);
    this.coverHp = this.maxCoverHp;
    this.coverBrokenAlerted = false;
    this.ordnanceCharges = DISPOSABLE_ORDNANCE.initialCharges + this.storyBonusRpg;
    this.coverOverlay.setVisible(true);
    this.syncOrdnanceButton();
    this.playerSp = Math.min(this.maxPlayerSp, this.maxPlayerSp + this.storyBonusSp);
    this.storyBonusSp = 0;
    this.storyBonusRpg = 0;
    this.inCover = true;
    this.coverHoldTime = 0;
    this.dodgeOffset = 0;
    this.dodgeIframeTimer = 0;
    this.dodgeCooldown = 0;
    this.pointerDown = false;
    this.fireCooldown = 0;
    this.parryWindow = 0;
    this.shieldWindow = 0;
    this.parryCooldown = 0;
    this.hitStopTimer = 0;
    this.redCircleTimer = 0;
    this.weaponRecoil = 0;
    this.weaponFlashTimer = 0;
    this.bannerTimer = 0;
    this.sealedWeaponId = null;
    this.sealTimer = 0;
    this.totalDamage = 0;
    this.parryCount = 0;
    this.battleElapsedSec = 0;
    this.paused = false;
    this.wheelOpen = false;
    this.mudraOpen = false;
    this.mudraStep = 0;
    document.getElementById('mudraModal')?.classList.add('hidden');
    document.getElementById('mudraBtn')?.classList.toggle('hidden', persona.id !== 'jiangshi_young');
    this.started = true;
    this.audio.startBgm();
    document.getElementById('tacticalBanner')?.classList.add('hidden');

    for (const w of WEAPONS) {
      this.magAmmo[w.id] = w.magSize;
    }
    this.selectWeapon(3);

    const spawnBoss = (faceKey: string | null) => {
      if (token !== this.battleToken || !this.started) return;
      this.boss = new BossEntity(this, width / 2, height * 0.4, persona, faceKey, {
        onFireMissiles: (ox, oy) => this.spawnMissileSalvo(ox, oy),
        onFireMagic: (ox, oy, drainSp) => this.spawnMagicOrb(ox, oy, drainSp),
        onFireHeavyPierce: (ox, oy) => this.spawnHeavyPierce(ox, oy),
        onPhase2Trigger: () => this.handlePhase2(),
        onPostureBreak: () => this.handlePostureBreak(),
        onTelegraphBanner: (_msg, isGold = false) => {
          this.audio.playWarningBeep();
          const bx = this.boss ? this.boss.root.x : width / 2;
          const by = this.boss ? this.boss.root.y : height * 0.36;
          this.spawnComicSfx(bx + (Math.random() < 0.5 ? -190 : 190), by - 35, isGold ? 'ゴゴゴゴゴ…' : 'ドドドドド!!', isGold ? '#c084fc' : '#f87171', -10, 32);
        },
        onSealWeapon: () => {
          this.sealedWeaponId = this.currentWeapon.id;
          this.sealTimer = 4.5;
          this.showBanner(`🔒 扣薪 HR 封印了你的【${this.currentWeapon.shortName}】！按 [Q] 切槍！`, false, 3.0);
        },
        onSpawnDecoy: (dx, dy) => this.spawnDecoyClone(dx, dy),
        onReflectPenalty: (dmg) => {
          this.playerHp = Math.max(0, this.playerHp - dmg);
          this.audio.playPlayerHurt();
          this.spawnFloatingText(width / 2, height * 0.72, `💔 冷戰反傷 -${dmg} HP!`, '#f43f5e');
          if (this.playerHp <= 0) this.finishBattle(false);
        },
      });
      const depthScale = this.computeBossDepthScale(height);
      this.boss.setBaseScale(depthScale);
      this.boss.root.setScale(depthScale);
      this.boss.setDisplayName(this.bossName);
      this.syncHud();
    };

    if (persona.hasFullBodyArt || (persona.puppet && !this.customFaceDataUrl)) {
      spawnBoss(null);
    } else {
      const faceSourceUrl = this.customFaceDataUrl || this.createPresetFacePreviewUrl(this.selectedPersonaId);
      if (this.activeFaceKey && this.textures.exists(this.activeFaceKey)) {
        this.textures.remove(this.activeFaceKey);
      }
      const faceKey = `boss_face_${Date.now()}`;
      this.activeFaceKey = faceKey;
      const img = new Image();
      img.onload = () => {
        if (token !== this.battleToken) return;
        this.textures.addImage(faceKey, img);
        spawnBoss(faceKey);
      };
      img.src = faceSourceUrl;
    }

    document.getElementById('titleModal')?.classList.add('hidden');
    document.getElementById('resultModal')?.classList.add('hidden');
    document.getElementById('weaponWheelModal')?.classList.add('hidden');
    document.getElementById('topHud')?.classList.remove('hidden');
    document.getElementById('bottomHud')?.classList.remove('hidden');
  }

  private clearEntities(): void {
    for (const p of this.projectiles) p.gfx.destroy();
    for (const rc of this.redCircles) rc.gfx.destroy();
    for (const m of this.minions) {
      m.sprite.destroy();
      m.hpFill.destroy();
    }
    this.projectiles = [];
    this.redCircles = [];
    this.minions = [];
  }

  private buildRadialWheel(): void {
    const svg = document.getElementById('radialWheelSvg');
    if (!svg) return;
    svg.innerHTML = '';

    const cx = 200;
    const cy = 200;
    const rOuter = 186;
    const rInner = 82;
    const count = WEAPONS.length;
    const step = (Math.PI * 2) / count;
    const ns = 'http://www.w3.org/2000/svg';

    WEAPONS.forEach((w, idx) => {
      const a0 = idx * step - Math.PI / 2 - step / 2;
      const a1 = a0 + step;
      const gap = 0.025;
      const sa = a0 + gap;
      const ea = a1 - gap;

      const x1 = cx + Math.cos(sa) * rOuter;
      const y1 = cy + Math.sin(sa) * rOuter;
      const x2 = cx + Math.cos(ea) * rOuter;
      const y2 = cy + Math.sin(ea) * rOuter;
      const x3 = cx + Math.cos(ea) * rInner;
      const y3 = cy + Math.sin(ea) * rInner;
      const x4 = cx + Math.cos(sa) * rInner;
      const y4 = cy + Math.sin(sa) * rInner;

      const d = `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`;

      const g = document.createElementNS(ns, 'g');
      g.setAttribute('class', 'wheel-sector');

      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'rgba(24, 24, 27, 0.92)');
      path.setAttribute('stroke', w.hexColor);
      path.setAttribute('stroke-width', '2');
      g.appendChild(path);

      const midA = (sa + ea) / 2;
      const rMid = (rInner + rOuter) / 2;
      const tx = cx + Math.cos(midA) * rMid;
      const ty = cy + Math.sin(midA) * rMid;

      const iconGroup = document.createElementNS(ns, 'g');
      iconGroup.setAttribute('transform', `translate(${tx - 13}, ${ty - 22}) scale(1.1)`);
      iconGroup.setAttribute('class', 'radial-svg-icon');
      iconGroup.innerHTML = w.svgPath;
      g.appendChild(iconGroup);

      const label = document.createElementNS(ns, 'text');
      label.setAttribute('x', String(tx));
      label.setAttribute('y', String(ty + 20));
      label.setAttribute('class', 'radial-label');
      label.textContent = w.shortName;
      g.appendChild(label);

      g.addEventListener('mouseenter', () => {
        path.setAttribute('fill', 'rgba(250, 204, 21, 0.25)');
        const titleEl = document.getElementById('wheelHubName');
        const descEl = document.getElementById('wheelHubDesc');
        if (titleEl) titleEl.textContent = w.name;
        if (descEl) descEl.textContent = w.desc;
      });
      g.addEventListener('mouseleave', () => {
        path.setAttribute('fill', 'rgba(24, 24, 27, 0.92)');
      });
      g.addEventListener('click', () => {
        this.selectWeapon(w.slot);
        this.toggleWeaponWheel(false);
      });

      svg.appendChild(g);
    });
  }

  private toggleWeaponWheel(forceState?: boolean): void {
    if (!this.started) return;
    this.wheelOpen = forceState !== undefined ? forceState : !this.wheelOpen;
    document.getElementById('weaponWheelModal')?.classList.toggle('hidden', !this.wheelOpen);
    if (this.wheelOpen) {
      this.pointerDown = false;
      this.tweens.pauseAll();
      const titleEl = document.getElementById('wheelHubName');
      const descEl = document.getElementById('wheelHubDesc');
      if (titleEl) titleEl.textContent = this.currentWeapon.name;
      if (descEl) descEl.textContent = this.currentWeapon.desc;
    } else if (!this.paused) {
      this.tweens.resumeAll();
    }
  }

  private bindInputs(): void {
    this.input.mouse?.disableContextMenu();
    this.input.addPointer(1);

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.started || this.paused || this.wheelOpen) return;
      this.aimX = pointer.x;
      this.aimY = pointer.y;
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.started || this.paused || this.wheelOpen) return;
      this.aimX = pointer.x;
      this.aimY = pointer.y;
      if (pointer.rightButtonDown()) {
        this.triggerParry();
      } else {
        this.pointerDown = true;
        if (!this.currentWeapon.auto) {
          this.tryFire();
        }
      }
    });

    this.input.on('pointerup', () => {
      this.pointerDown = false;
    });

    this.input.on('pointerupoutside', () => {
      this.pointerDown = false;
    });

    this.input.on('pointercancel', () => {
      this.pointerDown = false;
    });

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-Q', () => this.toggleWeaponWheel());
      kb.on('keydown-SPACE', () => this.started && !this.paused && !this.wheelOpen && this.triggerParry());
      kb.on('keydown-F', () => this.started && !this.paused && !this.wheelOpen && this.triggerParry());
      kb.on('keydown-G', () => this.started && !this.paused && !this.wheelOpen && this.fireDisposableOrdnance());
      kb.on('keydown-R', () => this.started && !this.paused && !this.wheelOpen && this.triggerManualReload());
      kb.on('keydown-E', () => this.started && !this.paused && !this.wheelOpen && this.openMudraQte());
      kb.on('keydown-ONE', () => this.selectWeapon(1));
      kb.on('keydown-TWO', () => this.selectWeapon(2));
      kb.on('keydown-THREE', () => this.selectWeapon(3));
      kb.on('keydown-FOUR', () => this.selectWeapon(4));
      kb.on('keydown-FIVE', () => this.selectWeapon(5));
      kb.on('keydown-SIX', () => this.selectWeapon(6));
      kb.on('keydown-ESC', () => {
        if (this.wheelOpen) this.toggleWeaponWheel(false);
        else if (this.started) this.togglePause(!this.paused);
      });
    }
  }

  private bindDomControls(): void {
    if (this.domBound) return;
    this.domBound = true;

    document.querySelectorAll('.persona-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.persona-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const pid = (btn.getAttribute('data-persona') as PersonaId | 'ghost_bride') || 'boss';
        this.selectedPersonaId = pid as PersonaId;
        const input = document.getElementById('bossInput') as HTMLInputElement | null;
        const deployBtn = document.getElementById('deployBtn') as HTMLButtonElement | null;
        if (pid === 'ghost_bride') {
          if (input) input.value = '鬼新娘・陰婚夜宴';
          if (deployBtn) deployBtn.textContent = '踏入喜堂 / 特別對決';
        } else {
          if (input) input.value = PERSONAS[pid].defaultName;
          if (deployBtn) deployBtn.textContent = '拔槍開戰 / DEPLOY';
        }
        this.updateFacePreview();
      });
    });

    const photoUpload = document.getElementById('photoUpload') as HTMLInputElement | null;
    photoUpload?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          // 裁切為圓形頭像 PNG
          const c = document.createElement('canvas');
          c.width = 180;
          c.height = 180;
          const ctx = c.getContext('2d')!;
          ctx.beginPath();
          ctx.arc(90, 90, 88, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 180, 180);
          this.customFaceDataUrl = c.toDataURL('image/png');
          this.updateFacePreview();
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('clearPhotoBtn')?.addEventListener('click', () => {
      this.customFaceDataUrl = null;
      if (photoUpload) photoUpload.value = '';
      this.updateFacePreview();
    });

    document.getElementById('wheelToggleBtn')?.addEventListener('click', () => this.toggleWeaponWheel());

    document.getElementById('deployBtn')?.addEventListener('click', () => {
      if (this.selectedPersonaId === ('ghost_bride' as PersonaId)) {
        this.audio.stopBgm();
        this.started = false;
        this.scene.start('GhostBrideScene');
        return;
      }
      const val = (document.getElementById('bossInput') as HTMLInputElement | null)?.value ?? '';
      if (window.matchMedia('(pointer: coarse)').matches) {
        void this.tryEnterFullscreen(true);
      }
      if (!this.sceneReady) {
        this.pendingBossName = val;
        const deployBtn = document.getElementById('deployBtn') as HTMLButtonElement | null;
        if (deployBtn) {
          deployBtn.disabled = true;
          deployBtn.textContent = '資源載入中...';
        }
        return;
      }
      this.startBattleWithStoryCheck(val);
    });
    this.syncTitleSaveUi();
    document.getElementById('openShopBtn')?.addEventListener('click', () => {
      this.renderShopModal();
      document.getElementById('shopModal')?.classList.remove('hidden');
    });
    document.getElementById('closeShopBtn')?.addEventListener('click', () => {
      document.getElementById('shopModal')?.classList.add('hidden');
      this.syncTitleSaveUi();
    });
    document.getElementById('unlockAllDemoBtn')?.addEventListener('click', () => {
      this.saveData.unlockedWeapons = WEAPONS.map((w) => w.id);
      persistSave(this.saveData);
      this.renderShopModal();
      this.syncTitleSaveUi();
    });
    document.getElementById('retryBtn')?.addEventListener('click', () => {
      const val = (document.getElementById('bossInput') as HTMLInputElement | null)?.value ?? '';
      this.startBattleWithStoryCheck(val);
    });
    this.syncTitleSaveUi();
    document.getElementById('openShopBtn')?.addEventListener('click', () => {
      this.renderShopModal();
      document.getElementById('shopModal')?.classList.remove('hidden');
    });
    document.getElementById('closeShopBtn')?.addEventListener('click', () => {
      document.getElementById('shopModal')?.classList.add('hidden');
      this.syncTitleSaveUi();
    });
    document.getElementById('unlockAllDemoBtn')?.addEventListener('click', () => {
      this.saveData.unlockedWeapons = WEAPONS.map((w) => w.id);
      persistSave(this.saveData);
      this.renderShopModal();
      this.syncTitleSaveUi();
    });
    document.getElementById('backMenuBtn')?.addEventListener('click', () => {
      this.started = false;
      this.battleToken++;
      this.tweens.killAll();
      this.tweens.resumeAll();
      this.clearEntities();
      if (this.boss) this.boss.root.destroy();
      document.getElementById('tacticalBanner')?.classList.add('hidden');
      document.getElementById('resultModal')?.classList.add('hidden');
      document.getElementById('topHud')?.classList.add('hidden');
      document.getElementById('bottomHud')?.classList.add('hidden');
      document.getElementById('titleModal')?.classList.remove('hidden');
    });
    document.getElementById('parryBtn')?.addEventListener('click', () => this.started && !this.paused && this.triggerParry());
    document.getElementById('ordnanceBtn')?.addEventListener('click', () => this.started && !this.paused && this.fireDisposableOrdnance());
    document.getElementById('reloadBtn')?.addEventListener('click', () => this.started && !this.paused && this.triggerManualReload());
    document.getElementById('mudraBtn')?.addEventListener('click', () => this.started && !this.paused && this.openMudraQte());
    document.querySelectorAll('.mudra-seal-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const seal = (btn as HTMLElement).dataset.seal ?? '';
        this.handleMudraSealClick(seal);
      });
    });
    document.getElementById('muteBtn')?.addEventListener('click', (e) => {
      this.audio.setMuted(!this.audio.muted);
      (e.currentTarget as HTMLButtonElement).style.opacity = this.audio.muted ? '0.45' : '1';
    });
    document.getElementById('fullscreenBtn')?.addEventListener('click', () => {
      void this.toggleFullscreen();
    });
    document.getElementById('pauseBtn')?.addEventListener('click', () => this.started && this.togglePause(!this.paused));

    this.bindJoystick();
  }

  private async tryEnterFullscreen(lockLandscape = false): Promise<void> {
    try {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
      if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
      }
      if (lockLandscape && window.matchMedia('(pointer: coarse)').matches) {
        const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
        await orientation?.lock?.('landscape');
      }
    } catch {
      // iOS Safari / LINE 內建瀏覽器不支援時靜默降級，不影響遊玩
    }
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        await this.tryEnterFullscreen(window.matchMedia('(pointer: coarse)').matches);
      }
    } catch {
      // 忽略不支援全螢幕之瀏覽器錯誤
    }
  }

  /**
   * 綁定現代簡約圓形虛擬瞄準搖桿（1:1 即時位移追蹤：手指停，準心 0 毫秒立刻煞停，絕不漂移！）
   */
  private bindJoystick(): void {
    const zone = document.getElementById('aimJoystick');
    const knob = document.getElementById('aimKnob');
    if (!zone || !knob) return;

    const maxR = 36;
    const sensitivity = 4.2;
    let active = false;
    let prevX: number | null = null;
    let prevY: number | null = null;

    const moveStick = (clientX: number, clientY: number) => {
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

      if (prevX !== null && prevY !== null) {
        const dx = (clientX - prevX) * sensitivity;
        const dy = (clientY - prevY) * sensitivity;
        const { width, height } = this.scale;
        this.aimX = Math.max(20, Math.min(width - 20, this.aimX + dx));
        this.aimY = Math.max(24, Math.min(height - 40, this.aimY + dy));
      }
      prevX = clientX;
      prevY = clientY;
    };

    const startStick = (clientX: number, clientY: number) => {
      if (!this.started || this.paused || this.wheelOpen) return;
      active = true;
      zone.classList.add('active');
      prevX = clientX;
      prevY = clientY;
      moveStick(clientX, clientY);
      this.pointerDown = true;
      if (!this.currentWeapon.auto) {
        this.tryFire();
      }
    };

    const endStick = () => {
      if (!active) return;
      active = false;
      prevX = null;
      prevY = null;
      this.pointerDown = false;
      zone.classList.remove('active');
      knob.style.transform = 'translate(0, 0)';
    };

    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.touches[0];
      if (t) startStick(t.clientX, t.clientY);
    }, { passive: false });

    zone.addEventListener('touchmove', (e) => {
      if (!active) return;
      e.preventDefault();
      const t = e.touches[0];
      if (t) moveStick(t.clientX, t.clientY);
    }, { passive: false });

    zone.addEventListener('touchend', (e) => {
      e.preventDefault();
      endStick();
    }, { passive: false });

    zone.addEventListener('touchcancel', () => endStick());

    zone.addEventListener('mousedown', (e) => {
      e.preventDefault();
      startStick(e.clientX, e.clientY);
    });

    window.addEventListener('mousemove', (e) => {
      if (active) moveStick(e.clientX, e.clientY);
    });

    window.addEventListener('mouseup', () => {
      if (active) endStick();
    });
  }

  public selectWeapon(slot: number): void {
    const found = WEAPONS.find((w) => w.slot === slot);
    if (!found) return;
    if (!this.saveData.unlockedWeapons.includes(found.id)) {
      this.spawnFloatingText(this.scale.width / 2, this.scale.height * 0.65, `🔒 ${found.shortName}尚未解鎖！請至軍火商店購買`, '#fbbf24');
      return;
    }
    this.currentWeapon = found;
    this.isReloading = false;
    this.reloadTimer = 0;

    const iconEl = document.getElementById('currentWeaponIcon');
    if (iconEl) iconEl.innerHTML = getWeaponSvgHtml(found.id, 18);
    const lbl = document.getElementById('currentWeaponLabel');
    if (lbl) lbl.textContent = found.shortName;

    this.rebuildFirstPersonRig();
  }

  /**
   * 精細第一人稱武器視角：全面導入真實生成武器貼圖
   */
  private rebuildFirstPersonRig(): void {
    this.weaponGfx.removeAll(true);
    this.leftFistGfx.removeAll(true);
    this.rightFistGfx.removeAll(true);

    const isMelee = this.currentWeapon.id === 'melee';
    if (isMelee && this.selectedPersonaId === 'jiangshi_young' && this.textures.exists('fp_peach_sword')) {
      this.weaponGfx.setVisible(true);
      this.leftFistGfx.setVisible(false);
      this.rightFistGfx.setVisible(false);
      const sword = this.add.image(0, -108, 'fp_peach_sword').setDisplaySize(230, 260);
      this.weaponGfx.add(sword);
      this.muzzleFlashGfx = this.add.circle(-18, -210, 22, 0xfacc15, 0);
      this.weaponGfx.add(this.muzzleFlashGfx);
      return;
    }

    this.weaponGfx.setVisible(!isMelee);
    this.leftFistGfx.setVisible(isMelee);
    this.rightFistGfx.setVisible(isMelee);

    if (isMelee) {
      this.drawFistAndSlipper(this.leftFistGfx, false);
      this.drawFistAndSlipper(this.rightFistGfx, true);
      return;
    }

    const id = this.currentWeapon.id;
    let spriteKey: string | null = null;
    if (id === 'pistol') spriteKey = 'fp_pistol';
    else if (id === 'shotgun') spriteKey = 'fp_shotgun';
    else if (id === 'rifle' || id === 'smg') spriteKey = 'fp_rifle';

    if (spriteKey && this.textures.exists(spriteKey)) {
      const spr = this.add.image(-30, -110, spriteKey);
      const targetH = id === 'pistol' ? 230 : id === 'smg' ? 235 : 275;
      spr.setScale(targetH / spr.height);
      if (id === 'smg') spr.setTint(0xbfdbfe);
      this.muzzleFlashGfx = this.add.circle(-115, -195, 24, 0xfde047, 0);
      this.weaponGfx.add([spr, this.muzzleFlashGfx]);
      return;
    }

    // X-99 未來電漿脈衝槍（雙軌電漿發射器＋發光核心）
    const g = this.add.graphics();
    g.fillStyle(0x0f172a, 1);
    g.lineStyle(2.5, 0x38bdf8, 1);
    g.fillRoundedRect(-26, -152, 52, 174, 10);
    g.strokeRoundedRect(-26, -152, 52, 174, 10);
    g.fillStyle(0x1e293b, 1);
    g.fillRect(-16, -146, 32, 160);
    g.fillStyle(0x06b6d4, 0.92);
    g.fillRect(-8, -142, 16, 118);
    g.fillStyle(0xe0f2fe, 1);
    g.fillCircle(0, -148, 13);
    this.muzzleFlashGfx = this.add.circle(0, -168, 28, 0x22d3ee, 0);
    this.weaponGfx.add([g, this.muzzleFlashGfx]);
  }

  private drawFistAndSlipper(container: Phaser.GameObjects.Container, withSlipper: boolean): void {
    const g = this.add.graphics();
    if (withSlipper) {
      g.fillStyle(0xffffff, 1);
      g.lineStyle(4, 0x2563eb, 1);
      g.fillRoundedRect(-26, -122, 52, 98, 20);
      g.strokeRoundedRect(-26, -122, 52, 98, 20);
      g.fillStyle(0x2563eb, 1);
      g.fillRect(-23, -84, 46, 18);
    }
    g.fillStyle(0xfde68a, 1);
    g.lineStyle(3, 0x09090b, 1);
    g.fillRoundedRect(-22, -26, 44, 54, 14);
    g.strokeRoundedRect(-22, -26, 44, 54, 14);
    container.add(g);
  }

  private togglePause(forcePause: boolean): void {
    this.paused = forcePause;
    const btn = document.getElementById('pauseBtn');
    if (btn) {
      btn.innerHTML = this.paused
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
    }
    if (this.paused) {
      this.tweens.pauseAll();
      this.showBanner('戰鬥已暫停', true, 999);
    } else {
      if (!this.wheelOpen) this.tweens.resumeAll();
      this.bannerTimer = 0;
      document.getElementById('tacticalBanner')?.classList.add('hidden');
    }
  }

  /**
   * 展開能量防護罩（綾乃數值曲線）：
   * - 需至少 10 點防護罩值；展開總視窗 0.46s，前 0.22s 為黃金完美彈反窗
   * - 彈幕快碰到自己 (z >= 0.56) 且命中完美窗 => 彈反成功（反傷 Boss ＋ 回復 +28 防護罩值）
   * - 時機稍慢仍在防護罩餘窗 (z >= 0.36) => 抵銷成功（0 傷，消耗 16 防護罩值）
   * - 按太慢或能量不足 => 防護失敗受傷
   */
  private triggerParry(): void {
    if (this.parryCooldown > 0) return;
    if (this.playerSp < 10) {
      this.audio.playReloadClick();
      this.spawnFloatingText(this.scale.width / 2, this.scale.height * 0.72, '⚡ 防護罩能量不足!', '#94a3b8');
      return;
    }
    this.parryWindow = 0.28;
    this.shieldWindow = 0.52;
    this.parryCooldown = 0.45;
    if (!this.checkParryHits()) {
      this.spawnShieldEffect(this.scale.width / 2, this.scale.height * 0.74, 'open');
    }
  }

  private syncOrdnanceButton(): void {
    const btn = document.getElementById('ordnanceBtn');
    const badge = document.getElementById('ordnanceCountBadge');
    if (badge) badge.textContent = `x${this.ordnanceCharges}`;
    if (btn) {
      btn.classList.toggle('hidden', this.ordnanceCharges <= 0);
    }
  }

  /**
   * 一次性戰術重武（破甲 RPG）：單場有限次數，一鍵轟炸準心周邊範圍，用完按鈕即消失
   */
  private fireDisposableOrdnance(): void {
    if (!this.started || this.paused || this.wheelOpen || this.ordnanceCharges <= 0) return;
    this.ordnanceCharges--;
    this.syncOrdnanceButton();

    const worldPt = this.cameras.main.getWorldPoint(this.aimX, this.aimY);
    const tx = worldPt.x;
    const ty = worldPt.y;
    const { width, height } = this.scale;

    this.audio.playGunshot('rpg');
    this.audio.playExplosion();
    this.cameras.main.shake(260, 0.018);
    this.cameras.main.flash(140, 249, 115, 22);

    // 火箭尾焰軌跡與爆風環
    const trail = this.add.graphics().setDepth(32).setBlendMode(Phaser.BlendModes.ADD);
    trail.lineStyle(10, 0xf97316, 0.75);
    trail.lineBetween(width * 0.72, height - 40, tx, ty);
    this.tweens.add({ targets: trail, alpha: 0, duration: 180, onComplete: () => trail.destroy() });

    const blast = this.add.circle(tx, ty, 24, 0xfacc15, 0.85).setBlendMode(Phaser.BlendModes.ADD).setDepth(33);
    this.tweens.add({ targets: blast, scale: 6.5, alpha: 0, duration: 280, onComplete: () => blast.destroy() });
    this.spawnComicSfx(tx + (tx < width / 2 ? -95 : 95), ty - 35, 'ドガァァン!!', '#facc15', -11, 40);

    const dmg = DISPOSABLE_ORDNANCE.damage;
    const radius = DISPOSABLE_ORDNANCE.splashRadius;

    for (let i = this.redCircles.length - 1; i >= 0; i--) {
      const rc = this.redCircles[i];
      if (Phaser.Math.Distance.Between(tx, ty, rc.x, rc.y) <= radius) {
        rc.hp -= dmg;
        if (rc.hp <= 0) {
          rc.gfx.destroy();
          this.redCircles.splice(i, 1);
          this.spawnFloatingText(rc.x, rc.y, 'RPG 爆破弱點!', '#4ade80');
          if (this.redCircles.length === 0) this.boss.triggerStagger(3.6);
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (Phaser.Math.Distance.Between(tx, ty, p.x, p.y) <= radius) {
        p.gfx.destroy();
        this.projectiles.splice(i, 1);
      }
    }

    for (const part of this.boss.parts) {
      if (!part.destroyed && Phaser.Math.Distance.Between(tx, ty, part.worldX, part.worldY) <= radius) {
        const destroyedNow = this.boss.damagePart(part, Math.round(dmg * 1.4));
        if (destroyedNow) {
          this.showBanner(`💥 ${part.name} 破壞！架勢大幅削減！`, true, 1.8);
        }
      }
    }

    if (Phaser.Math.Distance.Between(tx, ty, this.boss.root.x, this.boss.root.y) <= radius + 40) {
      const res = this.boss.applyDamage(dmg, tx, 42);
      if (res.actualDamage > 0) {
        this.totalDamage += res.actualDamage;
        this.spawnFloatingText(tx, ty - 28, `-${res.actualDamage} RPG!!`, '#facc15');
      }
      if (this.boss.hp <= 0) this.finishBattle(true);
    }
  }

  private checkParryHits(): boolean {
    if (this.shieldWindow <= 0 && this.parryWindow <= 0) return false;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.parryable) continue;

      const isPerfect = this.parryWindow > 0 && p.z >= 0.48;
      const isBlock = !isPerfect && this.shieldWindow > 0 && p.z >= 0.32;
      if (!isPerfect && !isBlock) continue;

      const hitX = p.x;
      const hitY = p.y;
      const postureAdd = p.kind === 'heavyPierce' ? 52 : 36;

      p.gfx.destroy();
      this.projectiles.splice(i, 1);

      this.parryWindow = 0;
      this.shieldWindow = 0;

      if (isPerfect) {
        this.parryCount++;
        // 強化 Hitstop 頓幀（對齊 155ms 精準格擋定格張力）
        this.hitStopTimer = 0.155;
        this.playerSp = Math.min(this.maxPlayerSp, this.playerSp + 28);
        this.audio.playParryClang();
        this.spawnComicSfx(p.x + (p.x < this.scale.width / 2 ? -95 : 95), p.y - 30, 'メメタァ!!', '#fde047', -12, 34);
        this.cameras.main.shake(140, 0.014);
        this.spawnShieldEffect(hitX, hitY, 'parry');
        this.spawnFloatingText(hitX, hitY - 34, '⚡ 完美彈返 +28 防護罩', '#facc15');
        this.spawnReflectedBolt(hitX, hitY, postureAdd);
      } else {
        this.hitStopTimer = 0.065;
        this.playerSp = Math.max(0, this.playerSp - 16);
        this.audio.playShieldBlock();
        this.cameras.main.shake(70, 0.005);
        this.spawnComicSfx(p.x + (p.x < this.scale.width / 2 ? -85 : 85), p.y - 25, 'カキィン!', '#38bdf8', -8, 28);
        this.spawnFloatingText(hitX, hitY - 18, '🛡️ 防護罩抵銷 (-16)', '#38bdf8');
        this.spawnShieldEffect(hitX, hitY, 'block');
      }
      return true;
    }
    return false;
  }

  private spawnShieldEffect(x: number, y: number, mode: 'open' | 'parry' | 'block'): void {
    const g = this.add.graphics().setDepth(35).setBlendMode(Phaser.BlendModes.ADD);
    const isParry = mode === 'parry';
    const color = isParry ? 0xfacc15 : 0x38bdf8;
    const radius = isParry ? 78 : mode === 'block' ? 68 : 58;

    g.fillStyle(color, isParry ? 0.28 : 0.16);
    g.fillCircle(x, y, radius);
    g.lineStyle(isParry ? 5 : 3.5, color, 0.95);
    g.strokeCircle(x, y, radius);
    g.lineStyle(1.8, 0xe0f2fe, 0.75);
    g.strokeCircle(x, y, radius * 0.72);

    // 8 向能量放射光束（借鑑 GuardContact 接觸張力）
    if (mode !== 'open') {
      const rays = 8;
      for (let i = 0; i < rays; i++) {
        const ang = 0.19 + (i * Math.PI * 2) / rays;
        const inner = radius * 0.9;
        const outer = radius + (isParry ? 56 : 32);
        g.lineStyle(isParry ? 3 : 2, color, 0.92);
        g.lineBetween(
          x + Math.cos(ang) * inner,
          y + Math.sin(ang) * inner,
          x + Math.cos(ang) * outer,
          y + Math.sin(ang) * outer
        );
      }
    }

    this.tweens.add({
      targets: g,
      scale: isParry ? 1.38 : 1.16,
      alpha: 0,
      duration: isParry ? 260 : 210,
      onComplete: () => g.destroy(),
    });

    if (mode !== 'open') {
      const shardCount = isParry ? 18 : 10;
      for (let i = 0; i < shardCount; i++) {
        const ang = i * 2.39996;
        const spd = (isParry ? 95 : 65) + (i % 5) * 26;
        const shardColor = i % 3 === 0 ? 0xfef08a : isParry ? 0x82f9d1 : 0x38bdf8;
        const shard = this.add.triangle(x, y, 0, -5, 4, 4, -4, 4, shardColor, 0.95).setDepth(36);
        this.tweens.add({
          targets: shard,
          x: x + Math.cos(ang) * spd,
          y: y + Math.sin(ang) * spd + 22,
          angle: (i % 2 === 0 ? 1 : -1) * 240,
          alpha: 0,
          duration: isParry ? 340 : 240,
          ease: 'Cubic.Out',
          onComplete: () => shard.destroy(),
        });
      }
    }
  }

  private spawnReflectedBolt(sx: number, sy: number, postureAdd: number): void {
    const bolt = this.add.image(sx, sy, 'vfx_lightning_orb').setDisplaySize(54, 54).setBlendMode(Phaser.BlendModes.ADD).setDepth(32);
    this.tweens.add({
      targets: bolt,
      x: this.boss.root.x,
      y: this.boss.root.y - 12,
      duration: 200,
      ease: 'Cubic.In',
      onComplete: () => {
        bolt.destroy();
        if (this.boss.hp > 0) {
          const res = this.boss.applyDamage(115, this.boss.root.x, postureAdd);
          this.totalDamage += res.actualDamage;
          this.spawnFloatingText(this.boss.root.x, this.boss.root.y - 40, `反彈 -${res.actualDamage} (架勢+${postureAdd}%)`, '#facc15');
          if (this.boss.hp <= 0) this.finishBattle(true);
        }
      },
    });
  }

  public override update(_time: number, deltaMs: number): void {
    if (!this.started || this.paused || this.wheelOpen || !this.boss) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    this.battleElapsedSec += dt;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    const { width, height } = this.scale;
    const timeSec = this.battleElapsedSec;

    if (this.sealTimer > 0) {
      this.sealTimer -= dt;
      if (this.sealTimer <= 0) this.sealedWeaponId = null;
    }

    // 掩體擁有真實耐用度：歸零即崩壞（不再 2 秒自動秒修），僅在放開射擊時允許換彈
    if (!this.pointerDown) {
      const maxMag = this.currentWeapon.magSize;
      if ((this.magAmmo[this.currentWeapon.id] ?? maxMag) < maxMag && !this.isReloading) {
        this.isReloading = true;
        this.reloadTimer = this.currentWeapon.reloadSec;
        this.audio.playReloadClick();
      }
    } else if ((this.magAmmo[this.currentWeapon.id] ?? 0) > 0) {
      // 彈匣還有子彈時探頭開火可中斷戰術換彈；打光空倉時則會完成換彈並自動恢復連射
      this.isReloading = false;
    }

    if (this.coverHp <= 0) {
      this.coverOverlay.setVisible(false);
      if (!this.coverBrokenAlerted) {
        this.coverBrokenAlerted = true;
        this.audio.playExplosion();
        this.cameras.main.shake(200, 0.015);
        this.spawnComicSfx(width / 2, height - 115, 'ガシャン!!', '#ef4444', -7, 36);
        this.showBanner('💥 掩體徹底崩壞！無法再蹲下防禦！', false, 2.4);
      }
    } else {
      this.coverOverlay.setVisible(true);
      const ratio = this.coverHp / this.maxCoverHp;
      if (ratio < 0.3) {
        this.coverOverlay.setStrokeStyle(3, 0xef4444, 0.5 + Math.abs(Math.sin(timeSec * 10)) * 0.5);
      } else if (ratio < 0.6) {
        this.coverOverlay.setStrokeStyle(3, 0xfacc15, 0.8);
      } else {
        this.coverOverlay.setStrokeStyle(3, 0x38bdf8, 0.65);
      }
    }

    this.inCover = !this.pointerDown && this.coverHp > 0;
    if (this.inCover) {
      this.coverHoldTime += dt;
    } else {
      this.coverHoldTime = 0;
    }

    if (this.isReloading) {
      this.reloadTimer -= dt * (this.inCover ? 1.35 : 1.0);
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.magAmmo[this.currentWeapon.id] = this.currentWeapon.magSize;
        this.audio.playReloadClick();
      }
    }

    const cam = this.cameras.main;
    const targetZoom = this.inCover ? 1.0 : 1.1;
    const targetScrollY = this.inCover ? 0 : -14;
    cam.zoom = Phaser.Math.Linear(cam.zoom, targetZoom, Math.min(1, dt * 9));
    cam.scrollY = Phaser.Math.Linear(cam.scrollY, targetScrollY, Math.min(1, dt * 9));
    cam.scrollX = Phaser.Math.Linear(cam.scrollX, this.dodgeOffset * 0.45, Math.min(1, dt * 12));

    const targetCoverY = this.inCover ? height - 46 : height + 44;
    this.coverOverlay.y = Phaser.Math.Linear(this.coverOverlay.y, targetCoverY, Math.min(1, dt * 10));

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.pointerDown && this.currentWeapon.auto) {
      this.tryFire();
    }
    this.weaponRecoil = Math.max(0, this.weaponRecoil - dt * 110);
    this.weaponFlashTimer = Math.max(0, this.weaponFlashTimer - dt);
    const bob = Math.sin(timeSec * 5) * 4;
    const coverDrop = this.inCover ? 65 : 0;

    if (this.currentWeapon.id === 'melee') {
      const lPunch = this.meleeSide === 0 ? this.weaponRecoil * 2.2 : 0;
      const rPunch = this.meleeSide === 1 ? this.weaponRecoil * 2.2 : 0;
      this.leftFistGfx.setPosition(width * 0.28 + (this.aimX - width * 0.5) * 0.04, height - 18 + bob + coverDrop - lPunch);
      this.rightFistGfx.setPosition(width * 0.72 + (this.aimX - width * 0.5) * 0.04, height - 16 + bob + coverDrop - rPunch);
      this.leftFistGfx.rotation = -0.18;
      this.rightFistGfx.rotation = 0.22;
    } else {
      const wx = width * 0.72 + (this.aimX - width * 0.5) * 0.05 + this.weaponRecoil * 0.35;
      const wy = height - 8 + (this.aimY - height * 0.5) * 0.03 + bob + coverDrop + this.weaponRecoil * 0.9;
      const aimAngle = Math.atan2(this.aimY - wy, this.aimX - wx) + Math.PI * 0.5;
      this.weaponGfx.setPosition(wx, wy);
      this.weaponGfx.rotation = this.isReloading ? 0.38 : aimAngle * 0.35 - this.weaponRecoil * 0.008;
      this.muzzleFlashGfx.setAlpha(this.weaponFlashTimer > 0 ? 0.95 : 0);
    }

    this.playerSp = Math.min(this.maxPlayerSp, this.playerSp + getSpRegenRate(this.saveData) * dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.dodgeIframeTimer = Math.max(0, this.dodgeIframeTimer - dt);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    if (this.shieldWindow > 0 || this.parryWindow > 0) {
      this.parryWindow = Math.max(0, this.parryWindow - dt);
      this.shieldWindow = Math.max(0, this.shieldWindow - dt);
      this.checkParryHits();
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        document.getElementById('tacticalBanner')?.classList.add('hidden');
      }
    }

    const patrolMargin = Math.min(200, width * 0.22);
    this.boss.update(dt, timeSec, this.coverHoldTime, patrolMargin, width - patrolMargin);
    this.updateMinions(dt);
    this.updateProjectiles(dt, timeSec);
    this.updateRedCircles(dt);
    this.drawAmbientMotes(dt, timeSec, width, height);
    this.drawVignette(timeSec);
    this.drawCrosshair();
    this.syncHud();
  }

  private drawAmbientMotes(dt: number, timeSec: number, width: number, height: number): void {
    this.ambientGfx.clear();
    const isP2 = this.boss.phase === 2;
    const color = isP2 ? this.boss.persona.accentColor : 0x94a3b8;
    const speedMult = isP2 ? 1.85 : 1.0;
    for (const m of this.ambientMotes) {
      m.y -= m.speed * speedMult * dt;
      m.x += Math.sin(timeSec * 1.4 + m.phase) * 12 * dt;
      if (m.y < -10) {
        m.y = height + 10;
        m.x = Math.random() * width;
      }
      const alpha = (0.18 + Math.abs(Math.sin(timeSec * 2 + m.phase)) * 0.25) * (isP2 ? 1.3 : 1);
      this.ambientGfx.fillStyle(color, Math.min(0.6, alpha));
      this.ambientGfx.fillCircle(m.x, m.y, m.r);
    }
  }

  private drawVignette(timeSec: number): void {
    this.vignetteGfx.clear();
    const { width, height } = this.scale;
    if (this.playerHp < this.maxPlayerHp * 0.35) {
      const alpha = 0.2 + Math.sin(timeSec * 8) * 0.12;
      this.vignetteGfx.lineStyle(18, 0xef4444, alpha);
      this.vignetteGfx.strokeRect(0, 0, width, height);
    } else if (this.inCover) {
      this.vignetteGfx.lineStyle(10, 0x38bdf8, 0.16);
      this.vignetteGfx.strokeRect(0, 0, width, height);
    }
  }

  private tryFire(): void {
    if (this.fireCooldown > 0 || this.isReloading) return;
    const w = this.currentWeapon;
    if (this.sealedWeaponId === w.id) {
      this.spawnFloatingText(this.aimX, this.aimY - 22, '🔒 此武器已被 HR 封印！請按 [Q] 切槍！', '#fb7185');
      return;
    }

    const ammo = this.magAmmo[w.id] ?? 0;
    if (ammo <= 0) {
      this.isReloading = true;
      this.reloadTimer = w.reloadSec * 0.9;
      this.audio.playReloadClick();
      this.spawnFloatingText(this.aimX, this.aimY - 24, '彈匣打空！慢速裝填...', '#fbbf24');
      return;
    }
    if (this.playerSp < w.spCost) {
      this.spawnFloatingText(this.aimX, this.aimY - 20, 'SP 不足!', '#c084fc');
      return;
    }

    if (w.id !== 'melee') {
      this.magAmmo[w.id] = ammo - 1;
    } else {
      this.meleeSide = 1 - this.meleeSide;
    }
    this.playerSp -= w.spCost;
    this.fireCooldown = w.fireRateMs / 1000;
    this.weaponRecoil = w.recoil;
    this.weaponFlashTimer = 0.06;
    this.audio.playGunshot(w.id);
    this.cameras.main.shake(55, w.id === 'plasma' ? 0.005 : 0.003);

    const worldPt = this.cameras.main.getWorldPoint(this.aimX, this.aimY);
    if (w.id === 'plasma') {
      const { width, height } = this.scale;
      const mx = width * 0.72 + (this.aimX - width * 0.5) * 0.05;
      const my = height - 95;
      const beam = this.add.graphics().setDepth(31).setBlendMode(Phaser.BlendModes.ADD);
      beam.lineStyle(8, 0x06b6d4, 0.55);
      beam.lineBetween(mx, my, worldPt.x, worldPt.y);
      beam.lineStyle(3, 0xe0f2fe, 0.98);
      beam.lineBetween(mx, my, worldPt.x, worldPt.y);
      this.tweens.add({ targets: beam, alpha: 0, duration: 110, onComplete: () => beam.destroy() });
    }
    for (let i = 0; i < w.pellets; i++) {
      const hx = worldPt.x + (Math.random() - 0.5) * w.spreadPx * 2;
      const hy = worldPt.y + (Math.random() - 0.5) * w.spreadPx * 2;
      this.resolveShotHit(hx, hy, w);
    }
  }

  private resolveShotHit(hx: number, hy: number, w: WeaponDef): void {
    for (let i = this.redCircles.length - 1; i >= 0; i--) {
      const rc = this.redCircles[i];
      if (Phaser.Math.Distance.Between(hx, hy, rc.x, rc.y) <= rc.radius) {
        if (rc.kind === 'white') {
          // 誤擊白圈：立刻觸發 Boss 反擊懲罰
          rc.gfx.destroy();
          this.redCircles.splice(i, 1);
          this.playerHp = Math.max(0, this.playerHp - 12);
          this.audio.playPlayerHurt();
          this.cameras.main.shake(170, 0.015);
          this.spawnHitSpark(hx, hy, 0xffffff);
          this.spawnFloatingText(rc.x, rc.y, '誤擊白圈！反擊 -12 HP!', '#f43f5e');
          if (this.playerHp <= 0) this.finishBattle(false);
          return;
        }

        rc.hp -= w.damage;
        this.spawnHitSpark(hx, hy, 0xef4444);
        if (rc.hp <= 0) {
          rc.gfx.destroy();
          this.redCircles.splice(i, 1);
          this.spawnFloatingText(rc.x, rc.y, '弱點擊破!', '#4ade80');
          const redRemaining = this.redCircles.some((c) => c.kind === 'red');
          if (!redRemaining) {
            for (const wCircle of this.redCircles) wCircle.gfx.destroy();
            this.redCircles = [];
            this.boss.triggerStagger(3.6);
          }
        }
        return;
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const scaleFactor = 0.65 + p.z * 0.85;
      const hitRadius = p.kind === 'missile' ? 42 * scaleFactor : p.kind === 'magic' ? 48 * scaleFactor : 0;
      if (hitRadius > 0 && Phaser.Math.Distance.Between(hx, hy, p.x, p.y) <= hitRadius) {
        p.hp -= w.damage;
        this.spawnHitSpark(hx, hy, p.kind === 'missile' ? 0xf97316 : 0x38bdf8);
        if (p.vfxSprite) {
          this.tweens.add({ targets: p.vfxSprite, scale: 1.25, duration: 60, yoyo: true });
        }
        if (p.hp <= 0) {
          p.gfx.destroy();
          this.projectiles.splice(i, 1);
          this.audio.playExplosion();
          this.spawnHitSpark(p.x, p.y, 0xfacc15);
          this.spawnFloatingText(p.x, p.y, p.kind === 'missile' ? '攔截飛彈!' : '擊破魔法!', '#fbbf24');
        } else {
          this.spawnFloatingText(p.x, p.y - 12, `-${w.damage}`, '#e2e8f0');
        }
        return;
      }
    }

    const bScale = this.boss.root.scale;
    for (const part of this.boss.parts) {
      if (!part.destroyed && Phaser.Math.Distance.Between(hx, hy, part.worldX, part.worldY) <= part.radius * bScale) {
        const dmg = Math.round(w.damage * w.armorMult);
        const destroyedNow = this.boss.damagePart(part, dmg);
        this.totalDamage += dmg;
        this.playerSp = Math.min(this.maxPlayerSp, this.playerSp + w.spGainOnHit);
        this.spawnHitSpark(hx, hy, 0x38bdf8);
        this.spawnFloatingText(hx, hy - 18, `-${dmg} (${part.name})`, '#38bdf8');
        if (destroyedNow) {
          this.audio.playExplosion();
          this.spawnComicSfx(part.worldX + (part.worldX < this.scale.width / 2 ? -70 : 70), part.worldY - 25, 'ドガァァン!!', '#fb923c', -8, 34);
          this.showBanner(`💥 ${part.name} 破壞！架勢大幅削減！`, true, 1.8);
        }
        if (this.boss.hp <= 0) this.finishBattle(true);
        return;
      }
    }

    for (let i = this.minions.length - 1; i >= 0; i--) {
      const m = this.minions[i];
      if (Phaser.Math.Distance.Between(hx, hy, m.x, m.y) <= 44) {
        if (m.isDecoy) {
          this.playerHp = Math.max(0, this.playerHp - 10);
          this.spawnFloatingText(m.x, m.y - 20, '🐍 打到假分身！毒霧反噬 -10 HP', '#a855f7');
          m.sprite.destroy();
          m.hpFill.destroy();
          this.minions.splice(i, 1);
          if (this.playerHp <= 0) this.finishBattle(false);
          return;
        }
        m.hp -= w.damage;
        m.hpFill.width = 50 * Math.max(0, m.hp / m.maxHp);
        this.spawnHitSpark(hx, hy, 0xfb923c);
        if (m.hp <= 0) {
          m.sprite.destroy();
          m.hpFill.destroy();
          this.minions.splice(i, 1);
          this.audio.playExplosion();
        }
        return;
      }
    }

    if (
      this.boss.hp > 0 &&
      Math.abs(hx - this.boss.root.x) <= 68 * bScale &&
      Math.abs(hy - this.boss.root.y) <= 108 * bScale
    ) {
      const isStaggered = this.boss.aiState === 'STAGGERED';
      const isCoreHit = this.boss.coreExposedTimer > 0 && Math.abs(hx - this.boss.root.x) <= 44 * bScale;
      const upgradedDmg = Math.round(w.damage * getDamageMult(this.saveData));
      const baseDmg = isStaggered ? Math.round(upgradedDmg * w.staggerMult) : upgradedDmg;
      const res = this.boss.applyDamage(baseDmg, hx, w.id === 'plasma' ? 12 : 4, hy);
      this.totalDamage += res.actualDamage;
      this.playerSp = Math.min(this.maxPlayerSp, this.playerSp + w.spGainOnHit);
      this.spawnHitSpark(hx, hy, isCoreHit ? 0xf472b6 : isStaggered ? 0xfacc15 : 0xffffff);
      if (res.actualDamage > 0) {
        const tag = isCoreHit ? ' CORE HIT 2.0x!' : isStaggered ? ' CRIT!' : '';
        const col = isCoreHit ? '#f472b6' : isStaggered ? '#facc15' : '#ffffff';
        this.spawnFloatingText(hx, hy - 20, `-${res.actualDamage}${tag}`, col);
      }
      if (this.boss.hp <= 0) this.finishBattle(true);
      return;
    }

    // 未命中頭目或任何目標時，於著彈點顯示彈孔、火星與煙塵動畫
    this.spawnMissImpact(hx, hy, w.color);
  }

  private spawnMissImpact(x: number, y: number, weaponColor: number): void {
    const hole = this.add.circle(x, y, 4.5, 0x09090b, 0.72).setDepth(18);
    hole.setStrokeStyle(1.5, weaponColor, 0.85);
    this.tweens.add({ targets: hole, alpha: 0, scale: 1.4, duration: 360, onComplete: () => hole.destroy() });

    const smoke = this.add.circle(x, y, 7, 0x94a3b8, 0.45).setDepth(18);
    this.tweens.add({ targets: smoke, y: y - 16, scale: 2.2, alpha: 0, duration: 280, onComplete: () => smoke.destroy() });

    for (let i = 0; i < 3; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 12 + Math.random() * 18;
      const chip = this.add.circle(x, y, 2.2, weaponColor, 0.9).setBlendMode(Phaser.BlendModes.ADD).setDepth(19);
      this.tweens.add({
        targets: chip,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist + 6,
        alpha: 0,
        duration: 180,
        onComplete: () => chip.destroy(),
      });
    }
  }

  private spawnMissileSalvo(ox: number, oy: number): void {
    const { width, height } = this.scale;
    const pid = this.boss?.persona.id ?? 'boss';
    const isGf = pid === 'girlfriend';
    const salvoTagMap: Record<string, { label: string; tint: number; trail: number }> = {
      girlfriend: { label: '已讀不回', tint: 0xf472b6, trail: 0xf472b6 },
      ceo: { label: '畫大餅', tint: 0xfacc15, trail: 0xfacc15 },
      hr: { label: '退假單', tint: 0xfb7185, trail: 0xfb7185 },
      colleague: { label: '截圖存證', tint: 0xc084fc, trail: 0xc084fc },
      blue_camp: { label: '白皮書', tint: 0x60a5fa, trail: 0x60a5fa },
      green_camp: { label: '聲波彈', tint: 0x34d399, trail: 0x34d399 },
    };
    const theme = salvoTagMap[pid];

    // Phase 2+ 升級為 5 發扇形齊射，Phase 1 為 3 發
    const fanOffsets = this.boss && this.boss.phase >= 2 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
    for (const i of fanOffsets) {
      if (this.projectiles.length >= 16) break;
      const gfx = this.add.container(ox, oy).setDepth(18);
      let body: Phaser.GameObjects.Image | undefined;
      if (isGf) {
        const heart = this.add.graphics();
        heart.fillStyle(0xf472b6, 0.95);
        heart.fillCircle(-12, -8, 14);
        heart.fillCircle(12, -8, 14);
        heart.fillTriangle(-26, -2, 26, -2, 0, 26);
        heart.lineStyle(3, 0xfef08a, 0.95);
        heart.strokeCircle(0, 4, 28);
        const tag = this.add.text(0, 34, '已讀不回', {
          fontFamily: '"Microsoft JhengHei", sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#fbcfe8',
          stroke: '#000000',
          strokeThickness: 4,
        }).setOrigin(0.5);
        gfx.add([heart, tag]);
      } else {
        body = this.add.image(0, 0, 'vfx_missile').setDisplaySize(74, 74).setBlendMode(Phaser.BlendModes.ADD);
        if (theme) body.setTint(theme.tint);
        gfx.add(body);
        if (theme) {
          const tag = this.add.text(0, 38, theme.label, {
            fontFamily: '"Microsoft JhengHei", sans-serif',
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#000000',
            strokeThickness: 3,
          }).setOrigin(0.5);
          gfx.add(tag);
        }
      }

      this.projectiles.push({
        kind: 'missile',
        x: ox,
        y: oy,
        vx: (width / 2 + i * 115 - ox) * 0.56,
        vy: (height * 0.78 - oy) * 0.56,
        z: 0.04,
        speedZ: 0.44,
        damage: 12,
        hp: 30,
        parryable: false,
        piercesCover: false,
        drainSp: false,
        gfx,
        vfxSprite: body,
        trailColor: theme ? theme.trail : 0xf97316,
      });
    }
  }

  private spawnMagicOrb(ox: number, oy: number, drainSp: boolean): void {
    const { width, height } = this.scale;
    const pid = this.boss?.persona.id ?? 'boss';
    const personaSpells: Record<string, MagicSpellTheme[]> = {
      girlfriend: [
        { label: '「自己想錯在哪!!」', textureKey: 'vfx_fire_orb', tint: 0xf472b6, textColor: '#f9a8d4', damage: 16 },
        { label: '「別人的男友都…」', textureKey: 'vfx_lightning_orb', tint: 0xfb7185, textColor: '#fda4af', damage: 17 },
      ],
      ceo: [
        { label: '今年沒年終!!', textureKey: 'vfx_fire_orb', tint: 0xfacc15, textColor: '#fef08a', damage: 16 },
      ],
      hr: [
        { label: '考績打丙等!!', textureKey: 'vfx_lightning_orb', tint: 0xfb7185, textColor: '#fda4af', damage: 16 },
      ],
      colleague: [
        { label: '截圖給主管!!', textureKey: 'vfx_lightning_orb', tint: 0xc084fc, textColor: '#d8b4fe', damage: 15 },
      ],
      blue_camp: [
        { label: '剪綵金剪刀斬!!', textureKey: 'vfx_heavy_slash', tint: 0x60a5fa, textColor: '#93c5fd', damage: 17 },
      ],
      green_camp: [
        { label: '直播大聲公!!', textureKey: 'vfx_lightning_orb', tint: 0x34d399, textColor: '#6ee7b7', damage: 17 },
      ],
    };
    const pool = pid === 'jiangshi_young'
      ? [{ label: '屍毒鬼火', textureKey: 'vfx_ghost_fire', tint: 0xffffff, textColor: '#2dd4bf', damage: 18 }]
      : personaSpells[pid] ?? WORKPLACE_SPELLS;
    const spell = pool[Math.floor(Math.random() * pool.length)];
    this.spawnFloatingText(ox, oy - 36, spell.label, spell.textColor);

    const gfx = this.add.container(ox, oy).setDepth(18);
    const vfxSprite = this.add.image(0, 0, spell.textureKey).setDisplaySize(86, 86).setTint(spell.tint).setBlendMode(Phaser.BlendModes.ADD);

    const spellTag = this.add
      .text(0, 44, spell.label, {
        fontFamily: '"Microsoft JhengHei", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const parryHint = this.add
      .text(0, -48, '⚔️ 可彈反!', {
        fontFamily: '"Microsoft JhengHei", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setVisible(false);

    const parryRing = this.add.circle(0, 0, 44).setStrokeStyle(3, 0xfacc15, 0);
    gfx.add([vfxSprite, spellTag, parryHint, parryRing]);

    this.projectiles.push({
      kind: 'magic',
      x: ox,
      y: oy,
      vx: (width / 2 - ox) * 0.55,
      vy: (height * 0.72 - oy) * 0.55,
      z: 0.05,
      speedZ: 0.48,
      damage: spell.damage,
      hp: 34,
      parryable: true,
      piercesCover: false,
      drainSp,
      homing: this.boss && this.boss.phase >= 2 && Math.random() < 0.45,
      gfx,
      vfxSprite,
      parryHint,
      trailColor: spell.tint === 0xffffff ? 0x38bdf8 : spell.tint,
    });
  }

  private spawnHeavyPierce(ox: number, oy: number): void {
    const { width, height } = this.scale;
    const gfx = this.add.container(ox, oy).setDepth(19);
    const slash = this.add.image(0, 0, 'vfx_heavy_slash').setDisplaySize(148, 78).setBlendMode(Phaser.BlendModes.ADD);
    // 隨機左右斜劈角度，打破單一固定方向
    slash.rotation = (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.48);

    const parryHint = this.add
      .text(0, -44, '⚔️ 急件破甲斬・可彈反!', {
        fontFamily: '"Microsoft JhengHei", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setVisible(false);
    const parryRing = this.add.circle(0, 0, 52).setStrokeStyle(3, 0xfacc15, 0);
    gfx.add([slash, parryHint, parryRing]);

    this.projectiles.push({
      kind: 'heavyPierce',
      x: ox,
      y: oy,
      vx: (width / 2 - ox) * 0.65,
      vy: (height * 0.74 - oy) * 0.65,
      z: 0.05,
      speedZ: 0.64,
      damage: 28,
      hp: 999,
      parryable: true,
      piercesCover: true,
      drainSp: false,
      gfx,
      parryHint,
      trailColor: 0xe11d48,
    });
  }

  private spawnDecoyClone(x: number, y: number): void {
    const clampedX = Phaser.Math.Clamp(x, 120, this.scale.width - 120);
    const sprite = this.add.image(clampedX, y, this.boss.persona.bodyTexture).setScale(0.24).setAlpha(0.72).setTint(0xc084fc).setDepth(13);
    const hpFill = this.add.rectangle(clampedX - 25, y - 55, 50, 5, 0xa855f7).setOrigin(0, 0.5).setDepth(14);
    this.minions.push({ x: clampedX, y, baseY: y, vx: 90, hp: 50, maxHp: 50, attackTimer: 99, castWindup: 0, isDecoy: true, sprite, hpFill });
    this.showBanner('小報告同事放出【假分身】！別打錯人！', false, 2.0);
  }

  private handlePhase2(): void {
    // 轉階段不顯示遮擋主畫面的文字描述，改用視覺震動＋JoJo 漫畫擬聲詞演出
    this.audio.setBgmPhase(2);
    this.audio.playWarningBeep();
    this.cameras.main.flash(180, 147, 51, 234);
    this.cameras.main.shake(170, 0.011);
    const { width, height } = this.scale;
    this.spawnComicSfx(width / 2 - 230, height * 0.28, 'ゴゴゴゴゴ…', '#c084fc', -12, 40);
    this.spawnComicSfx(width / 2 + 230, height * 0.31, 'ドドドドド!!', '#f87171', 10, 38);

    this.redCircleTimer = 6.5;
    const rcSpreadX = Math.min(165, width * 0.28);
    // 紅白混合圈檢定：3 個移動紅圈 + 1 個干擾白圈（誤擊白圈觸發反擊）
    const circlesToSpawn: Array<{ kind: 'red' | 'white'; ox: number; oy: number; vx: number; vy: number }> = [
      { kind: 'red', ox: -rcSpreadX, oy: 20, vx: 38, vy: -18 },
      { kind: 'red', ox: 0, oy: -38, vx: -34, vy: 20 },
      { kind: 'red', ox: rcSpreadX, oy: 20, vx: -40, vy: -16 },
      { kind: 'white', ox: 0, oy: 42, vx: 46, vy: 12 },
    ];
    for (const spec of circlesToSpawn) {
      const rx = width / 2 + spec.ox;
      const ry = height * 0.34 + spec.oy;
      const gfx = this.add.container(rx, ry).setDepth(22);
      const isWhite = spec.kind === 'white';

      const outerArc = this.add.graphics();
      outerArc.lineStyle(3.5, isWhite ? 0xf8fafc : 0xef4444, 0.95);
      for (let seg = 0; seg < 4; seg++) {
        const startA = seg * (Math.PI / 2) + 0.18;
        outerArc.beginPath();
        outerArc.arc(0, 0, 36, startA, startA + 1.15);
        outerArc.strokePath();
      }
      outerArc.lineStyle(2, isWhite ? 0x94a3b8 : 0xfef08a, 0.8);
      outerArc.lineBetween(-44, 0, -28, 0);
      outerArc.lineBetween(28, 0, 44, 0);
      outerArc.lineBetween(0, -44, 0, -28);
      outerArc.lineBetween(0, 28, 0, 44);

      const timerArc = this.add.graphics();
      const core = this.add.circle(0, 0, 11, isWhite ? 0xffffff : 0xfef08a, 0.92);
      const innerPulse = this.add.circle(0, 0, 20, isWhite ? 0xe2e8f0 : 0xef4444, 0.25);

      gfx.add([innerPulse, outerArc, timerArc, core]);
      this.redCircles.push({
        kind: spec.kind,
        x: rx,
        y: ry,
        vx: spec.vx,
        vy: spec.vy,
        hp: 70,
        maxHp: 70,
        radius: isWhite ? 30 : 42,
        gfx,
        outerArc,
        timerArc,
      });
    }

    const minionSpreadX = Math.min(230, width * 0.34);
    for (const side of [-1, 1]) {
      const mx = width / 2 + side * minionSpreadX;
      const my = height * 0.44;
      const sprite = this.add.image(mx, my, this.boss.persona.minionTexture).setScale(0.22).setDepth(14);
      const hpFill = this.add.rectangle(mx - 25, my - 46, 50, 5, 0xf97316).setOrigin(0, 0.5).setDepth(15);
      this.minions.push({ x: mx, y: my, baseY: my, vx: side * -65, hp: 140, maxHp: 140, attackTimer: 3.2, castWindup: 0, isDecoy: false, sprite, hpFill });
    }
  }

  private handlePostureBreak(): void {
    this.audio.playPostureBreak();
    this.cameras.main.shake(220, 0.015);
    const bx = this.boss ? this.boss.root.x : this.scale.width / 2;
    const by = this.boss ? this.boss.root.y : this.scale.height * 0.36;
    this.spawnComicSfx(bx + 195, by - 45, 'バキィィン!!', '#facc15', 11, 38);
    this.showBanner('⚡ 架勢崩潰！快切重武器處決 (1.8x)！', true, 2.4);
  }

  private updateMinions(dt: number): void {
    const { width } = this.scale;
    const t = this.battleElapsedSec;
    for (const m of this.minions) {
      m.x += m.vx * dt;
      if (m.x < 90 || m.x > width - 90) m.vx *= -1;

      const hoverY = m.baseY + Math.sin(t * 4.5 + m.x * 0.02) * 7;
      m.y = hoverY;
      m.sprite.setPosition(m.x, m.y);
      m.hpFill.setPosition(m.x - 25, m.y - 48);

      if (!m.isDecoy) {
        if (m.castWindup > 0) {
          // 施法起手預兆：浮高、發亮微縮放抖動
          m.castWindup -= dt;
          m.sprite.setPosition(m.x, m.y - 10);
          m.sprite.setScale(0.24 + Math.sin(t * 28) * 0.015);
          m.sprite.setTint(0xfef08a);
          if (m.castWindup <= 0) {
            m.sprite.clearTint();
            m.sprite.setScale(0.22);
            m.attackTimer = 4.2;
            this.spawnMagicOrb(m.x, m.y - 12, false);
          }
        } else {
          m.sprite.rotation = Math.sign(m.vx) * 0.06;
          m.attackTimer -= dt;
          if (m.attackTimer <= 0) {
            m.castWindup = 0.55;
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number, _timeSec: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      // 飛彈一開始較慢 (0.14)，越接近越快加速衝臉 (0.14 + z^1.55 * 0.95)
      const dz = p.kind === 'missile' ? (0.14 + Math.pow(p.z, 1.55) * 0.95) * dt : p.speedZ * dt;
      p.z += dz;
      const depthBoost = p.kind === 'missile' ? 0.35 + Math.pow(p.z, 1.35) * 1.6 : 1.0;
      if (p.homing && p.z < 0.75) {
        const targetX = this.scale.width / 2 + this.dodgeOffset * 0.35;
        p.vx += (targetX - p.x) * 1.4 * dt;
      }
      p.x += p.vx * depthBoost * dt;
      p.y += p.vy * depthBoost * dt;
      p.gfx.setPosition(p.x, p.y);
      const scale = p.kind === 'missile' ? 0.36 + Math.pow(p.z, 1.45) * 1.6 : 0.45 + p.z * 1.05;
      p.gfx.setScale(scale);

      if (p.vfxSprite && p.kind === 'magic') {
        p.vfxSprite.rotation += dt * 4.5;
      }

      if (p.trailColor && Math.random() < 0.55) {
        const spark = this.add.circle(p.x + (Math.random() - 0.5) * 18, p.y + (Math.random() - 0.5) * 18, 4.5, p.trailColor, 0.75).setBlendMode(Phaser.BlendModes.ADD).setDepth(17);
        this.tweens.add({ targets: spark, scale: 0.2, alpha: 0, duration: 240, onComplete: () => spark.destroy() });
      }

      if (p.parryable) {
        const ready = p.z >= 0.48;
        const ring = p.gfx.list[p.gfx.list.length - 1] as Phaser.GameObjects.Arc;
        ring.setStrokeStyle(3.5, 0xfacc15, ready ? 0.95 : 0);
        if (p.parryHint) p.parryHint.setVisible(ready);
      }

      if (p.z >= 1.0) {
        this.resolveIncomingHit(p);
        p.gfx.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private resolveIncomingHit(p: IncomingProjectile): void {
    if (this.dodgeIframeTimer > 0) {
      this.spawnFloatingText(this.scale.width / 2, this.scale.height * 0.65, '💨 閃避成功!', '#4ade80');
      return;
    }

    if (!p.piercesCover && this.inCover && this.coverHp > 0) {
      this.coverHp = Math.max(0, this.coverHp - p.damage);
      this.audio.playShieldBlock();
      this.cameras.main.shake(90, 0.005);
      this.spawnFloatingText(this.scale.width / 2, this.scale.height * 0.78, `🛡️ 掩體抵擋 -${p.damage}`, '#38bdf8');
      return;
    }

    this.playerHp = Math.max(0, this.playerHp - p.damage);
    if (p.drainSp) {
      this.playerSp = Math.max(0, this.playerSp - 20);
    }
    this.audio.playPlayerHurt();
    this.cameras.main.shake(180, 0.014);
    this.spawnFloatingText(this.scale.width / 2, this.scale.height * 0.7, `💥 受到重創 -${p.damage} HP`, '#ef4444');
    if (this.playerHp <= 0) {
      this.finishBattle(false);
    }
  }

  private updateRedCircles(dt: number): void {
    if (this.redCircles.length === 0) return;
    this.redCircleTimer -= dt;
    const ratio = Math.max(0, this.redCircleTimer / 6.5);
    const { width, height } = this.scale;

    for (const rc of this.redCircles) {
      rc.x += rc.vx * dt;
      rc.y += rc.vy * dt;
      if (rc.x < 100 || rc.x > width - 100) rc.vx *= -1;
      if (rc.y < height * 0.16 || rc.y > height * 0.52) rc.vy *= -1;
      rc.gfx.setPosition(rc.x, rc.y);

      rc.outerArc.rotation += dt * (rc.kind === 'white' ? -2.0 : 2.4);
      rc.timerArc.clear();
      rc.timerArc.lineStyle(3, rc.kind === 'white' ? 0x94a3b8 : 0xfacc15, 0.9);
      rc.timerArc.beginPath();
      rc.timerArc.arc(0, 0, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      rc.timerArc.strokePath();
    }

    if (this.redCircleTimer <= 0) {
      const hasRedLeft = this.redCircles.some((c) => c.kind === 'red');
      for (const rc of this.redCircles) rc.gfx.destroy();
      this.redCircles = [];
      if (hasRedLeft) {
        this.playerHp = Math.max(0, this.playerHp - 28);
        this.audio.playExplosion();
        this.cameras.main.shake(220, 0.016);
        this.showBanner('紅圈未及時擊破！遭受全場衝擊 -28 HP', false, 2.0);
        if (this.playerHp <= 0) this.finishBattle(false);
      }
    }
  }

  private drawCrosshair(): void {
    this.crosshairGfx.clear();
    const { width, height } = this.scale;
    const worldPt = this.cameras.main.getWorldPoint(this.aimX, this.aimY);
    const x = worldPt.x;
    const y = worldPt.y;
    const wid = this.currentWeapon.id;
    const spread = 12 + this.weaponRecoil * 0.48;

    // 1. 戰術雷射瞄準線（非近戰且探頭或待命時由槍口射向準星）
    if (wid !== 'melee') {
      const muzzleX = width * 0.72 + (this.aimX - width * 0.5) * 0.05 - 35;
      const muzzleY = height - (this.inCover ? 35 : 95) + this.weaponRecoil * 0.4;
      const laserColor = this.isReloading ? 0x38bdf8 : 0x22c55e;
      this.crosshairGfx.lineStyle(3, laserColor, 0.35);
      this.crosshairGfx.lineBetween(muzzleX, muzzleY, x, y);
      this.crosshairGfx.lineStyle(1.3, 0xffffff, 0.85);
      this.crosshairGfx.lineBetween(muzzleX, muzzleY, x, y);
      this.crosshairGfx.fillStyle(laserColor, 0.9);
      this.crosshairGfx.fillCircle(x, y, 4);
      this.crosshairGfx.fillStyle(0xffffff, 1);
      this.crosshairGfx.fillCircle(x, y, 1.8);
    }

    // 2. 依武器類型切換經典 COD 風格準心
    const reticleColor = this.isReloading ? 0x38bdf8 : this.weaponFlashTimer > 0 ? 0xfacc15 : 0xf59e0b;
    if (wid === 'melee') {
      this.crosshairGfx.lineStyle(2.5, 0xfbbf24, 0.95);
      this.crosshairGfx.strokeCircle(x, y, 16 + this.weaponRecoil * 0.3);
    } else if (wid === 'pistol') {
      this.crosshairGfx.lineStyle(2.2, 0xffffff, 0.92);
      this.crosshairGfx.lineBetween(x - spread - 8, y, x - spread + 3, y);
      this.crosshairGfx.lineBetween(x + spread - 3, y, x + spread + 8, y);
      this.crosshairGfx.lineBetween(x, y + spread - 3, x, y + spread + 8);
    } else if (wid === 'shotgun') {
      const r = 28 + this.weaponRecoil * 0.4;
      this.crosshairGfx.lineStyle(2.2, reticleColor, 0.92);
      this.crosshairGfx.strokeCircle(x, y, r);
      this.crosshairGfx.lineStyle(2.2, 0xffffff, 0.92);
      this.crosshairGfx.lineBetween(x - r - 6, y, x - r + 4, y);
      this.crosshairGfx.lineBetween(x + r - 4, y, x + r + 6, y);
      this.crosshairGfx.lineBetween(x, y - r - 6, x, y - r + 4);
      this.crosshairGfx.lineBetween(x, y + r - 4, x, y + r + 6);
    } else if (wid === 'plasma') {
      const r = 18 + this.weaponRecoil * 0.35;
      this.crosshairGfx.lineStyle(2.4, 0x22d3ee, 0.95);
      this.crosshairGfx.lineBetween(x, y - r, x + r, y);
      this.crosshairGfx.lineBetween(x + r, y, x, y + r);
      this.crosshairGfx.lineBetween(x, y + r, x - r, y);
      this.crosshairGfx.lineBetween(x - r, y, x, y - r);
      this.crosshairGfx.fillStyle(0xe0f2fe, 0.95);
      this.crosshairGfx.fillCircle(x, y, 2.5);
    } else {
      this.crosshairGfx.lineStyle(2.2, 0xffffff, 0.92);
      this.crosshairGfx.lineBetween(x - spread - 10, y, x - spread, y);
      this.crosshairGfx.lineBetween(x + spread, y, x + spread + 10, y);
      this.crosshairGfx.lineBetween(x, y - spread - 10, x, y - spread);
      this.crosshairGfx.lineBetween(x, y + spread, x, y + spread + 10);
    }
  }

  private redrawGrid(width: number, height: number): void {
    this.gridGfx.clear();
    this.gridGfx.lineStyle(1, 0x38bdf8, 0.16);
    for (let i = -5; i <= 5; i++) {
      this.gridGfx.lineBetween(width / 2 + i * 70, height * 0.48, width / 2 + i * 310, height);
    }
  }

  private computeBossDepthScale(height: number): number {
    return Phaser.Math.Clamp((height * 0.35) / 250, 0.58, 1.08);
  }

  private handleViewportResize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.cameras.main.setViewport(0, 0, width, height);

    if (this.bgImage) {
      this.bgImage.setPosition(width / 2, height / 2);
      const scale = Math.max(width / this.bgImage.width, height / this.bgImage.height);
      this.bgImage.setScale(scale);
    }
    if (this.bgFallbackRect) {
      this.bgFallbackRect.setPosition(width / 2, height / 2).setSize(width, height);
    }

    this.redrawGrid(width, height);
    this.ambientGfx = this.add.graphics().setDepth(4).setBlendMode(Phaser.BlendModes.ADD);
    this.ambientMotes = Array.from({ length: 26 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.4 + (i % 4) * 0.75,
      speed: 14 + (i % 5) * 8,
      phase: i * 0.7,
    }));
    this.coverOverlay.setPosition(width / 2, this.inCover ? height - 46 : height + 44);
    this.coverOverlay.setSize(width + 140, 108);

    this.aimX = Phaser.Math.Clamp(this.aimX, 20, width - 20);
    this.aimY = Phaser.Math.Clamp(this.aimY, 24, height - 40);

    if (this.boss) {
      const margin = Math.min(200, width * 0.22);
      this.boss.root.x = Phaser.Math.Clamp(this.boss.root.x, margin, width - margin);
      this.boss.setBaseY(height * 0.4);
      this.boss.setBaseScale(this.computeBossDepthScale(height));
    }
  }

  private spawnHitSpark(x: number, y: number, color: number): void {
    const dot = this.add.circle(x, y, 8, color, 0.9).setBlendMode(Phaser.BlendModes.ADD).setDepth(30);
    this.tweens.add({ targets: dot, scale: 2.2, alpha: 0, duration: 140, onComplete: () => dot.destroy() });
  }

  private spawnFloatingText(x: number, y: number, msg: string, color: string): void {
    const txt = this.add
      .text(x, y, msg, {
        fontFamily: '"Microsoft JhengHei", sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(38);

    this.tweens.add({ targets: txt, y: y - 42, alpha: 0, duration: 750, onComplete: () => txt.destroy() });
  }

  /**
   * 產生 JoJo 風日漫誇張片假名擬聲詞特效（固定於側邊空白處彈出，不遮擋中央瞄準區）
   */
  private spawnComicSfx(x: number, y: number, sfx: string, color: string, angleDeg = -10, sizePx = 34): void {
    const clampedX = Phaser.Math.Clamp(x, 95, this.scale.width - 95);
    const clampedY = Phaser.Math.Clamp(y, 90, this.scale.height - 150);
    const txt = this.add
      .text(clampedX, clampedY, sfx, {
        fontFamily: '"Yu Gothic UI", "Meiryo", "Microsoft JhengHei", sans-serif',
        fontSize: `${sizePx}px`,
        fontStyle: 'bold italic',
        color,
        stroke: '#09090b',
        strokeThickness: 8,
        shadow: { offsetX: 3, offsetY: 4, color: '#000000', blur: 0, fill: true },
      })
      .setOrigin(0.5)
      .setAngle(angleDeg)
      .setScale(0.35)
      .setDepth(37);

    this.tweens.add({
      targets: txt,
      scale: 1.15,
      y: clampedY - 12,
      duration: 140,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: txt,
          scale: 1.0,
          y: clampedY - 36,
          x: clampedX + (Math.random() - 0.5) * 8,
          alpha: 0,
          duration: 850,
          delay: 180,
          onComplete: () => txt.destroy(),
        });
      },
    });
  }

  private showBanner(msg: string, isStagger: boolean, sec: number): void {
    const el = document.getElementById('tacticalBanner');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('stagger', isStagger);
    el.classList.remove('hidden');
    this.bannerTimer = sec;
  }

  private syncHud(): void {
    if (!this.boss) return;

    (document.getElementById('playerHpFill') as HTMLElement).style.width = `${(this.playerHp / this.maxPlayerHp) * 100}%`;
    (document.getElementById('playerHpText') as HTMLElement).textContent = String(this.playerHp);
    (document.getElementById('coverHpFill') as HTMLElement).style.width = `${(this.coverHp / this.maxCoverHp) * 100}%`;
    (document.getElementById('coverHpText') as HTMLElement).textContent = String(Math.ceil(this.coverHp));
    (document.getElementById('playerSpFill') as HTMLElement).style.width = `${(this.playerSp / this.maxPlayerSp) * 100}%`;
    (document.getElementById('playerSpText') as HTMLElement).textContent = String(Math.floor(this.playerSp));

    const coverBadge = document.getElementById('coverStateBadge');
    if (coverBadge) {
      const coverBroken = this.coverHp <= 0;
      coverBadge.className = `cover-badge ${coverBroken ? 'broken' : this.inCover ? 'in-cover' : 'exposed'}`;
      coverBadge.textContent = this.isReloading
        ? `🔄 換彈中 (${this.reloadTimer.toFixed(1)}s)`
        : coverBroken
          ? '💔 掩體崩壞'
          : this.inCover
            ? '🛡️ 掩體內'
            : '🔥 探頭射擊中';
    }

    const ammo = this.magAmmo[this.currentWeapon.id] ?? 0;
    (document.getElementById('ammoText') as HTMLElement).textContent =
      this.currentWeapon.id === 'melee' ? '∞' : `${ammo} / ${this.currentWeapon.magSize}`;
    const reloadBtn = document.getElementById('reloadBtn');
    if (reloadBtn) {
      const showReload =
        this.currentWeapon.id !== 'melee' &&
        !this.isReloading &&
        ammo < this.currentWeapon.magSize;
      reloadBtn.classList.toggle('hidden', !showReload);
    }
  }

  private triggerManualReload(): void {
    const w = this.currentWeapon;
    if (w.id === 'melee' || this.isReloading) return;
    const ammo = this.magAmmo[w.id] ?? 0;
    if (ammo >= w.magSize) return;
    this.isReloading = true;
    this.reloadTimer = w.reloadSec * 0.65;
    this.audio.playReloadClick();
    this.spawnFloatingText(this.aimX, this.aimY - 20, '⚡ 戰術快換中!', '#38bdf8');
  }

  private openMudraQte(): void {
    if (this.mudraOpen || this.selectedPersonaId !== 'jiangshi_young') return;
    if (this.playerSp < 50) {
      this.spawnFloatingText(this.scale.width / 2, this.scale.height * 0.72, '⚡ 靈氣不足 50！', '#94a3b8');
      return;
    }
    this.mudraOpen = true;
    this.mudraStep = 0;
    this.paused = true;
    this.tweens.pauseAll();
    const prog = document.getElementById('mudraProgress');
    if (prog) prog.textContent = '○ ○ ○';
    document.getElementById('mudraModal')?.classList.remove('hidden');
  }

  private handleMudraSealClick(seal: string): void {
    if (!this.mudraOpen) return;
    const expected = this.mudraSeq[this.mudraStep];
    if (seal === expected) {
      this.mudraStep++;
      this.audio.playReloadClick();
      const marks = this.mudraSeq.map((_, idx) => (idx < this.mudraStep ? '●' : '○')).join(' ');
      const prog = document.getElementById('mudraProgress');
      if (prog) prog.textContent = marks;
      if (this.mudraStep >= this.mudraSeq.length) {
        this.castMudraThunder(1.4);
      }
    } else {
      this.castMudraThunder(0.8);
    }
  }

  private castMudraThunder(mult: number): void {
    this.mudraOpen = false;
    this.paused = false;
    this.tweens.resumeAll();
    document.getElementById('mudraModal')?.classList.add('hidden');
    this.playerSp = Math.max(0, this.playerSp - 50);

    const dmg = Math.round(280 * mult);
    this.audio.playExplosion();
    this.cameras.main.flash(180, 56, 189, 248);
    this.cameras.main.shake(220, 0.016);
    if (this.boss) {
      this.spawnComicSfx(this.boss.root.x, this.boss.root.y - 40, mult > 1 ? '五雷掌心雷!!' : '小雷法!', '#38bdf8', -6, 36);
      const res = this.boss.applyDamage(dmg, this.boss.root.x, 45);
      this.totalDamage += res.actualDamage;
      this.spawnFloatingText(this.boss.root.x, this.boss.root.y - 30, `⚡ -${res.actualDamage}`, '#38bdf8');
      if (this.boss.hp <= 0) this.finishBattle(true);
    }
  }

  private finishBattle(victory: boolean): void {
    this.started = false;
    this.audio.stopBgm();
    const elapsedNum = Number(this.battleElapsedSec.toFixed(1));
    const elapsed = elapsedNum.toFixed(1);
    const rewards = recordBattleRewards(this.saveData, this.selectedPersonaId, victory, this.totalDamage, elapsedNum);
    this.syncTitleSaveUi();

    const epilogue =
      this.selectedPersonaId === 'girlfriend'
        ? victory
          ? '<div style="color:#f472b6;margin-top:6px;">「好啦…看在你這麼認真哄我的份上，這次就原諒你！晚上吃火鍋！」</div>'
          : '<div style="color:#fda4af;margin-top:6px;">「自己去旁邊想清楚錯在哪再來找我！（提示：優先打爆冷戰結界儀）」</div>'
        : '';
    (document.getElementById('resultTitle') as HTMLElement).textContent = victory
      ? `${this.boss.persona.title}擊破！壓力徹底釋放！`
      : '體力歸零！被職場壓力淹沒';
    (document.getElementById('resultBody') as HTMLElement).innerHTML = `
      <div>累計輸出傷害：<strong>${this.totalDamage}</strong></div>
      <div>空間彈反成功：<strong>${this.parryCount} 次</strong></div>
      <div>戰鬥耗時：<strong>${elapsed} 秒</strong>${rewards.isNewBest ? ' <span style="color:#facc15;">[NEW RECORD]</span>' : ''}</div>
      <div style="margin-top:6px;color:#facc15;">獲得信用點：<strong>+${rewards.earnedCredits}</strong> ｜ 戰鬥經驗：<strong>+${rewards.earnedData}</strong></div>
      ${epilogue}
    `;
    document.getElementById('resultModal')?.classList.remove('hidden');
  }

  private syncTitleSaveUi(): void {
    const cEl = document.getElementById('titleCredits');
    const dEl = document.getElementById('titleBattleData');
    const sEl = document.getElementById('shopCredits');
    if (cEl) cEl.textContent = String(this.saveData.credits);
    if (dEl) dEl.textContent = String(this.saveData.battleData);
    if (sEl) sEl.textContent = String(this.saveData.credits);
  }

  private renderShopModal(): void {
    const body = document.getElementById('shopBody');
    if (!body) return;
    this.syncTitleSaveUi();

    const rows: string[] = [];
    const upgItems: Array<{ key: 'damageLv' | 'spRegenLv' | 'coverLv'; name: string; desc: string }> = [
      { key: 'damageLv', name: '火力強化模組', desc: '全武器傷害 +10% / 級' },
      { key: 'spRegenLv', name: '防護罩充能', desc: 'SP 回復速度 +15% / 級' },
      { key: 'coverLv', name: '掩體裝甲強化', desc: '掩體耐久 +25 HP / 級' },
    ];
    for (const u of upgItems) {
      const lv = this.saveData.upgrades[u.key];
      const cost = getUpgradeCost(lv);
      const maxed = lv >= 5;
      rows.push(`
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px;background:rgba(255,255,255,0.05);border-radius:8px;">
          <div><strong>${u.name} (Lv.${lv}/5)</strong><div style="font-size:11px;color:#94a3b8;">${u.desc}</div></div>
          <button type="button" class="primary-btn shop-upg-btn" data-upg="${u.key}" ${maxed || this.saveData.credits < cost ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">
            ${maxed ? '已滿級' : `${cost} 點`}
          </button>
        </div>
      `);
    }

    for (const w of WEAPONS) {
      if (w.id === 'melee' || w.id === 'smg') continue;
      const owned = this.saveData.unlockedWeapons.includes(w.id);
      const cost = WEAPON_UNLOCK_COSTS[w.id];
      rows.push(`
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px;background:rgba(255,255,255,0.05);border-radius:8px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="color:${w.hexColor};display:inline-flex;">${getWeaponSvgHtml(w.id, 18)}</span>
            <div><strong>${w.name}</strong><div style="font-size:11px;color:#94a3b8;">${w.desc}</div></div>
          </div>
          <button type="button" class="secondary-btn shop-wpn-btn" data-wpn="${w.id}" ${owned || this.saveData.credits < cost ? 'disabled' : ''} style="padding:4px 10px;font-size:12px;">
            ${owned ? '已擁有' : `解鎖 ${cost}`}
          </button>
        </div>
      `);
    }

    body.innerHTML = rows.join('');
    body.querySelectorAll('.shop-upg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn as HTMLElement).dataset.upg as 'damageLv' | 'spRegenLv' | 'coverLv';
        const lv = this.saveData.upgrades[key];
        const cost = getUpgradeCost(lv);
        if (lv < 5 && this.saveData.credits >= cost) {
          this.saveData.credits -= cost;
          this.saveData.upgrades[key]++;
          persistSave(this.saveData);
          this.renderShopModal();
        }
      });
    });
    body.querySelectorAll('.shop-wpn-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = (btn as HTMLElement).dataset.wpn as WeaponDef['id'];
        const cost = WEAPON_UNLOCK_COSTS[wid];
        if (!this.saveData.unlockedWeapons.includes(wid) && this.saveData.credits >= cost) {
          this.saveData.credits -= cost;
          this.saveData.unlockedWeapons.push(wid);
          persistSave(this.saveData);
          this.renderShopModal();
        }
      });
    });
  }

  private startBattleWithStoryCheck(bossName: string): void {
    if (this.selectedPersonaId !== 'girlfriend') {
      this.startBattle(bossName);
      return;
    }
    const modal = document.getElementById('storyModal');
    const speaker = document.getElementById('storySpeaker');
    const text = document.getElementById('storyText');
    const choices = document.getElementById('storyChoices');
    const skipBtn = document.getElementById('storySkipBtn');
    if (!modal || !speaker || !text || !choices || !skipBtn) {
      this.startBattle(bossName);
      return;
    }

    document.getElementById('titleModal')?.classList.add('hidden');
    speaker.textContent = '傲嬌女友 — 戰前對峙';
    text.textContent = '「你看看現在幾點了？訊息已讀三個小時是什麼意思？別跟我說你在加班寫程式！」';
    choices.innerHTML = '';

    let launched = false;
    const launch = (spBonus: number, rpgBonus: number) => {
      if (launched) return;
      launched = true;
      modal.classList.add('hidden');
      this.storyBonusSp = spBonus;
      this.storyBonusRpg = rpgBonus;
      this.startBattle(bossName);
    };

    const btnA = document.createElement('button');
    btnA.type = 'button';
    btnA.id = 'storyChoiceA';
    btnA.className = 'primary-btn';
    btnA.style.cssText = 'width:100%;min-height:44px;padding:10px 14px;touch-action:manipulation;pointer-events:auto;';
    btnA.textContent = '「寶貝我剛在修 Bug 啦！」（開局全滿防護罩）';
    btnA.onclick = () => launch(20, 0);

    const btnB = document.createElement('button');
    btnB.type = 'button';
    btnB.id = 'storyChoiceB';
    btnB.className = 'secondary-btn';
    btnB.style.cssText = 'width:100%;min-height:44px;padding:10px 14px;touch-action:manipulation;pointer-events:auto;background:rgba(63,63,70,0.95);color:#f8fafc;border:1px solid rgba(255,255,255,0.35);';
    btnB.textContent = '「我們先冷靜一下好不好？」（額外獲得 +1 發 RPG）';
    btnB.onclick = () => launch(0, 1);

    choices.appendChild(btnA);
    choices.appendChild(btnB);
    modal.classList.remove('hidden');
    skipBtn.onclick = () => launch(0, 0);
  }
}
