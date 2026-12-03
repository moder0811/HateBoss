import Phaser from 'phaser';
import { PersonaDef } from '../data/personas';
import { BossMeshRig } from './BossMeshRig';

export type BossAiState =
  | 'PATROL'
  | 'WINDUP_MISSILE'
  | 'WINDUP_MAGIC'
  | 'WINDUP_HEAVY_PIERCE'
  | 'REFLECT_SHIELD'
  | 'STAGGERED'
  | 'DEFEATED';

export interface BossPart {
  id: 'leftPart' | 'rightPart';
  name: string;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  glowRing: Phaser.GameObjects.Graphics;
  hpFill: Phaser.GameObjects.Rectangle;
  worldX: number;
  worldY: number;
  radius: number;
}

export interface BossAttackCallbacks {
  onFireMissiles: (originX: number, originY: number) => void;
  onFireMagic: (originX: number, originY: number, drainSp: boolean) => void;
  onFireHeavyPierce: (originX: number, originY: number) => void;
  onPhase2Trigger: () => void;
  onPostureBreak: () => void;
  onTelegraphBanner: (msg: string, isGold?: boolean) => void;
  onSealWeapon: () => void;
  onSpawnDecoy: (x: number, y: number) => void;
  onReflectPenalty: (dmg: number) => void;
}

/**
 * 5 大 Boss 統一分層骨架實體
 * - 使用真實生成貼圖（六管飛彈艙、魔導反應爐）取代幾何方塊。
 * - 支援自訂大頭照圓形合成並綁定頭部骨架，隨受擊、蓄力、破防同步擺動。
 * - 依 PersonaDef 執行 5 套截然不同的專屬機制。
 */
export class BossEntity {
  public readonly persona: PersonaDef;
  public readonly root: Phaser.GameObjects.Container;
  public readonly bodyContainer: Phaser.GameObjects.Container;
  public readonly bodySprite: Phaser.GameObjects.Image;
  public readonly meshRig: BossMeshRig | null = null;
  public readonly faceOverlay: Phaser.GameObjects.Image | null = null;
  public readonly puppetHead: Phaser.GameObjects.Image | null = null;
  public readonly auraGraphics: Phaser.GameObjects.Graphics;
  public readonly capeGraphics: Phaser.GameObjects.Graphics;
  public readonly leftLeg: Phaser.GameObjects.Container;
  public readonly rightLeg: Phaser.GameObjects.Container;
  public readonly leftArm: Phaser.GameObjects.Container;
  public readonly rightArm: Phaser.GameObjects.Container;
  public readonly parts: BossPart[] = [];

  private readonly speechContainer: Phaser.GameObjects.Container;
  private readonly speechBg: Phaser.GameObjects.Graphics;
  private readonly speechText: Phaser.GameObjects.Text;
  private speechTimer = 2.6;

  private readonly overheadContainer: Phaser.GameObjects.Container;
  private readonly overheadNameText: Phaser.GameObjects.Text;
  private readonly overheadHpText: Phaser.GameObjects.Text;
  private readonly overheadHpNextFill: Phaser.GameObjects.Rectangle;
  private readonly overheadHpFill: Phaser.GameObjects.Rectangle;
  private readonly overheadPostureFill: Phaser.GameObjects.Rectangle;
  private displayName: string;

  public hp: number;
  public maxHp: number;
  public posture = 0;
  public readonly maxPosture = 100;
  public phase: 1 | 2 | 3 = 1;
  public aiState: BossAiState = 'PATROL';
  public coreExposedTimer = 0;
  private coreGfx!: Phaser.GameObjects.Container;

  private baseY: number;
  private vx = 115;
  private stateTimer = 1.6;
  private actionCooldown = 1.8;
  private ceoHealTimer = 4.5;
  private hitFlashTimer = 0;
  private hitTilt = 0;
  private phase2Triggered = false;
  private phase3Triggered = false;
  private scriptIndex = 0;
  private readonly scriptTimeline: Array<'SALVO' | 'MAGIC' | 'SPECIAL' | 'HEAVY_PIERCE'> = [
    'SALVO',
    'MAGIC',
    'SPECIAL',
    'HEAVY_PIERCE',
  ];
  private smokeTimer = 0;
  private baseScale = 1.0;

  private readonly scene: Phaser.Scene;
  private readonly callbacks: BossAttackCallbacks;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    persona: PersonaDef,
    faceTextureKey: string | null,
    callbacks: BossAttackCallbacks
  ) {
    this.scene = scene;
    this.baseY = y;
    this.persona = persona;
    this.hp = persona.maxHp;
    this.maxHp = persona.maxHp;
    this.displayName = persona.defaultName;
    this.callbacks = callbacks;

    this.root = scene.add.container(x, y).setDepth(12);
    this.auraGraphics = scene.add.graphics();
    this.capeGraphics = scene.add.graphics();
    this.root.add([this.auraGraphics, this.capeGraphics]);

    // 雙腳／機械或異形步行關節（若為全身完整立繪則隱藏合成四肢，避免重複手腳）
    this.leftLeg = this.createArticulatedLeg(-28, 72, true);
    this.rightLeg = this.createArticulatedLeg(28, 72, false);
    this.root.add([this.leftLeg, this.rightLeg]);

    this.leftArm = this.createArticulatedArm(-54, -6, true);
    this.rightArm = this.createArticulatedArm(54, -6, false);
    this.root.add([this.leftArm, this.rightArm]);

    if (persona.hasFullBodyArt) {
      this.leftLeg.setVisible(false);
      this.rightLeg.setVisible(false);
      this.leftArm.setVisible(false);
      this.rightArm.setVisible(false);
    }

    // 本體＋紙娃娃拆件雙臂＋自訂或預設多表情頭像
    this.bodyContainer = scene.add.container(0, 0);
    const torsoKey = persona.puppet && scene.textures.exists(persona.puppet.torsoTexture)
      ? persona.puppet.torsoTexture
      : persona.bodyTexture;
    this.bodySprite = scene.add.image(0, -4, torsoKey);
    const targetHeight = 250;
    const scale = targetHeight / this.bodySprite.height;
    this.bodySprite.setScale(scale);
    this.bodyContainer.add(this.bodySprite);

    if (scene.game.renderer.type === Phaser.WEBGL && scene.textures.exists(torsoKey)) {
      this.meshRig = new BossMeshRig(scene, torsoKey, scale);
      this.bodyContainer.add(this.meshRig.mesh);
      this.bodySprite.setVisible(false);
    }

    if (persona.puppet && scene.textures.exists(persona.puppet.leftArmTexture) && scene.textures.exists(persona.puppet.rightArmTexture)) {
      this.leftArm.removeAll(true);
      this.rightArm.removeAll(true);
      this.leftArm.setPosition(-44, -66);
      this.rightArm.setPosition(44, -66);
      const lArmImg = scene.add.image(0, 0, persona.puppet.leftArmTexture).setOrigin(0.88, 0.08).setScale(scale);
      const rArmImg = scene.add.image(0, 0, persona.puppet.rightArmTexture).setOrigin(0.12, 0.08).setScale(scale);
      this.leftArm.add(lArmImg);
      this.rightArm.add(rArmImg);
    }

    if (faceTextureKey && scene.textures.exists(faceTextureKey)) {
      const faceY = persona.hasFullBodyArt ? -96 : persona.puppet ? -104 : -72;
      const faceSize = persona.hasFullBodyArt ? 44 : 62;
      this.faceOverlay = scene.add.image(0, faceY, faceTextureKey);
      this.faceOverlay.setDisplaySize(faceSize, faceSize);
      this.bodyContainer.add(this.faceOverlay);
    } else if (persona.puppet && scene.textures.exists(persona.puppet.headIdleTexture)) {
      this.puppetHead = scene.add.image(0, -108, persona.puppet.headIdleTexture);
      this.puppetHead.setDisplaySize(98, 98);
      this.bodyContainer.add(this.puppetHead);
    }

    this.root.add(this.bodyContainer);

    // 使用真實去背生成貼圖掛載左右部位（年輕殭屍使用專屬黃符與屍氣護臂）
    const isJiangshi = persona.specialMechanic === 'jiangshiYoung';
    this.parts.push(
      this.createPart('leftPart', persona.leftPartName, -92, -20, isJiangshi ? 'part_jiangshi_talisman' : 'part_missile_pod', isJiangshi ? 0xfacc15 : 0xf97316)
    );
    this.parts.push(
      this.createPart('rightPart', persona.rightPartName, 92, -20, isJiangshi ? 'part_jiangshi_armor' : 'part_arcane_core', isJiangshi ? 0x2dd4bf : 0x38bdf8)
    );

    // 胸口核心 (Core Hit 2.0x) 發光容器
    this.coreGfx = scene.add.container(0, -18).setVisible(false);
    const cOuter = scene.add.circle(0, 0, 34, 0xf472b6, 0.25).setStrokeStyle(3, 0xf472b6, 0.95);
    const cInner = scene.add.circle(0, 0, 15, 0x2dd4bf, 0.92).setStrokeStyle(2, 0xffffff, 0.95);
    const cLabel = scene.add.text(0, 42, 'CORE 2.0x', {
      fontFamily: 'ui-monospace, Consolas, monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#f472b6',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5);
    this.coreGfx.add([cOuter, cInner, cLabel]);
    this.bodyContainer.add(this.coreGfx);

    // 頭頂跟隨血條、架勢條與名稱銘牌（取代頂部固定資訊條）
    this.overheadContainer = scene.add.container(0, -158);
    const hudBg = scene.add.graphics();
    hudBg.fillStyle(0x09090b, 0.84);
    hudBg.lineStyle(1.5, 0xffffff, 0.22);
    hudBg.fillRoundedRect(-106, -22, 212, 42, 8);
    hudBg.strokeRoundedRect(-106, -22, 212, 42, 8);

    this.overheadNameText = scene.add
      .text(-98, -17, `${this.displayName} [P1]`, {
        fontFamily: '"Microsoft JhengHei", sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f4f4f5',
      })
      .setOrigin(0, 0);

    this.overheadHpText = scene.add
      .text(98, -17, `${this.hp}`, {
        fontFamily: 'ui-monospace, Consolas, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fca5a5',
      })
      .setOrigin(1, 0);

    const hpTrack = scene.add.rectangle(-98, 2, 196, 7, 0xffffff, 0.14).setOrigin(0, 0.5);
    this.overheadHpNextFill = scene.add.rectangle(-98, 2, 196, 7, 0x22c55e, 1).setOrigin(0, 0.5);
    this.overheadHpFill = scene.add.rectangle(-98, 2, 196, 7, 0xa855f7, 1).setOrigin(0, 0.5);
    const posTrack = scene.add.rectangle(-98, 12, 196, 4, 0xffffff, 0.12).setOrigin(0, 0.5);
    this.overheadPostureFill = scene.add.rectangle(-98, 12, 0, 4, 0xfacc15, 1).setOrigin(0, 0.5);

    this.overheadContainer.add([
      hudBg,
      this.overheadNameText,
      this.overheadHpText,
      hpTrack,
      this.overheadHpNextFill,
      this.overheadHpFill,
      posTrack,
      this.overheadPostureFill,
    ]);
    this.root.add(this.overheadContainer);

    // 日漫／JoJo 擬聲詞風格魄力抱怨詞（大字體、粗黑描邊、傾斜彈出）
    this.speechContainer = scene.add.container(145, -104);
    this.speechBg = scene.add.graphics();
    const shoutColor =
      persona.id === 'girlfriend' ? '#f9a8d4' : persona.id === 'jiangshi_young' ? '#5eead4' : '#fef08a';
    this.speechText = scene.add
      .text(0, 0, persona.quotes[0], {
        fontFamily: '"Microsoft JhengHei", "Impact", sans-serif',
        fontSize: '26px',
        fontStyle: 'bold italic',
        color: shoutColor,
        stroke: '#09090b',
        strokeThickness: 7,
        shadow: { offsetX: 3, offsetY: 3, color: '#000000', blur: 0, fill: true },
      })
      .setOrigin(0.5);
    this.speechContainer.add([this.speechBg, this.speechText]);
    this.root.add(this.speechContainer);
    this.setSpeech(persona.quotes[0], 2.8);
  }

  private createArticulatedLeg(ox: number, oy: number, isLeft: boolean): Phaser.GameObjects.Container {
    const leg = this.scene.add.container(ox, oy);
    const g = this.scene.add.graphics();
    const isMecha = this.persona.id === 'boss';
    const isAlien = this.persona.id === 'colleague';

    if (isMecha) {
      // 雙足重型機甲液壓腿＋機械爪足
      g.fillStyle(0x1e293b, 1);
      g.lineStyle(2, 0x94a3b8, 0.95);
      g.fillRoundedRect(-12, 0, 24, 34, 5);
      g.strokeRoundedRect(-12, 0, 24, 34, 5);
      g.fillStyle(0xef4444, 0.9);
      g.fillCircle(0, 14, 4);
      g.fillStyle(0x0f172a, 1);
      g.fillRoundedRect(-18, 32, 36, 14, 4);
    } else if (isAlien) {
      // 多節異形節肢長腿
      const dir = isLeft ? -1 : 1;
      g.lineStyle(6, 0x581c87, 1);
      g.lineBetween(0, 0, dir * 24, 20);
      g.lineBetween(dir * 24, 20, dir * 12, 46);
      g.fillStyle(0xa855f7, 1);
      g.fillCircle(dir * 24, 20, 4.5);
      g.fillCircle(dir * 12, 46, 4);
    } else {
      // 戰術長靴與護膝
      g.fillStyle(0x18181b, 1);
      g.lineStyle(1.8, this.persona.accentColor, 0.85);
      g.fillRoundedRect(-9, 0, 18, 36, 5);
      g.strokeRoundedRect(-9, 0, 18, 36, 5);
      g.fillStyle(0x09090b, 1);
      g.fillRoundedRect(-12, 34, 24, 12, 4);
    }

    leg.add(g);
    return leg;
  }

  private createArticulatedArm(ox: number, oy: number, isLeft: boolean): Phaser.GameObjects.Container {
    const arm = this.scene.add.container(ox, oy);
    const g = this.scene.add.graphics();
    const dir = isLeft ? -1 : 1;

    g.fillStyle(this.persona.capeColor, 1);
    g.lineStyle(2, this.persona.accentColor, 0.9);
    g.fillRoundedRect(dir > 0 ? -4 : -14, 0, 18, 44, 6);
    g.strokeRoundedRect(dir > 0 ? -4 : -14, 0, 18, 44, 6);
    g.fillStyle(this.persona.accentColor, 0.95);
    g.fillCircle(dir * 5, 4, 5);
    arm.add(g);
    return arm;
  }

  private createPart(
    id: 'leftPart' | 'rightPart',
    name: string,
    ox: number,
    oy: number,
    textureKey: string,
    barColor: number
  ): BossPart {
    const container = this.scene.add.container(ox, oy);
    const glowRing = this.scene.add.graphics();
    const hpBg = this.scene.add.rectangle(0, -35, 50, 5, 0x09090b, 0.9);
    const hpFill = this.scene.add.rectangle(-25, -35, 50, 3.5, barColor, 1).setOrigin(0, 0.5);

    const sprite = this.scene.add.image(0, 0, textureKey);
    sprite.setDisplaySize(58, 58);
    if (id === 'rightPart') {
      sprite.setBlendMode(Phaser.BlendModes.ADD);
    }

    if (this.persona.id === 'girlfriend') {
      sprite.setVisible(false);
      const custom = this.scene.add.graphics();
      if (id === 'leftPart') {
        // 冷戰結界儀：粉紅名牌包＋六角護盾框
        custom.fillStyle(0xf472b6, 0.9);
        custom.lineStyle(2.5, 0xfef08a, 1);
        custom.fillRoundedRect(-20, -10, 40, 28, 6);
        custom.strokeRoundedRect(-20, -10, 40, 28, 6);
        custom.lineStyle(3, 0xfef08a, 0.95);
        custom.strokeCircle(0, -14, 10);
      } else {
        // 情緒增幅器：閃爍「已讀不回」手機塔
        custom.fillStyle(0x18181b, 0.95);
        custom.lineStyle(2.5, 0xf472b6, 1);
        custom.fillRoundedRect(-14, -22, 28, 44, 5);
        custom.strokeRoundedRect(-14, -22, 28, 44, 5);
        custom.fillStyle(0xf43f5e, 1);
        custom.fillCircle(10, -18, 7);
      }
      container.add([glowRing, sprite, custom, hpBg, hpFill]);
    } else {
      container.add([glowRing, sprite, hpBg, hpFill]);
    }
    this.root.add(container);

    const partHp = this.persona.specialMechanic === 'jiangshiYoung' ? 260 : 420;
    return {
      id,
      name,
      hp: partHp,
      maxHp: partHp,
      destroyed: false,
      container,
      sprite,
      glowRing,
      hpFill,
      worldX: this.root.x + ox,
      worldY: this.root.y + oy,
      radius: 32,
    };
  }

  public setBaseScale(scale: number): void {
    this.baseScale = scale * (this.persona.visualScale ?? 1.0);
  }

  public setBaseY(y: number): void {
    this.baseY = y;
    this.root.y = y;
  }

  public setDisplayName(name: string): void {
    this.displayName = name;
    this.updateOverheadHud();
  }

  private updateOverheadHud(): void {
    const barCount = 5;
    const barSize = this.maxHp / barCount;
    const clampedHp = Math.max(0, this.hp);
    const activeBars = clampedHp <= 0 ? 0 : Math.min(barCount, Math.ceil(clampedHp / barSize));
    const prevFloor = Math.max(0, (activeBars - 1) * barSize);
    const currentRatio = activeBars === 0 ? 0 : Math.max(0, Math.min(1, (clampedHp - prevFloor) / barSize));

    const barColors = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0xa855f7];
    const currentColor = activeBars > 0 ? barColors[activeBars - 1] : 0x52525b;
    const nextColor = activeBars > 1 ? barColors[activeBars - 2] : 0x18181b;

    this.overheadHpNextFill.setFillStyle(nextColor, activeBars > 1 ? 0.9 : 0);
    this.overheadHpNextFill.width = activeBars > 1 ? 196 : 0;
    this.overheadHpFill.setFillStyle(currentColor, 1);
    this.overheadHpFill.width = 196 * currentRatio;

    const posRatio = Math.max(0, Math.min(1, this.posture / this.maxPosture));
    this.overheadPostureFill.width = 196 * posRatio;
    this.overheadNameText.setText(`${this.displayName} [P${this.phase}]`);
    this.overheadHpText.setText(`x${activeBars} ${clampedHp}`);
  }

  public setSpeech(text: string, duration = 2.6): void {
    this.speechText.setText(text);
    this.speechBg.clear();
    const side = Math.random() < 0.5 ? -1 : 1;
    this.speechContainer.setPosition(side * 138, -96 + (Math.random() - 0.5) * 24);
    this.speechContainer.setAngle(side * -8 + (Math.random() - 0.5) * 6);
    this.speechContainer.setScale(1.45);
    this.speechContainer.setVisible(true);
    this.scene.tweens.add({
      targets: this.speechContainer,
      scale: 1.0,
      duration: 220,
      ease: 'Back.Out',
    });
    this.speechTimer = duration;
  }

  public update(dt: number, timeSec: number, playerCoverDuration: number, minX: number, maxX: number): void {
    if (this.aiState === 'DEFEATED') return;

    const targetDepthScale = this.baseScale * (this.aiState === 'WINDUP_HEAVY_PIERCE' ? 1.14 : 1.0);
    this.root.setScale(Phaser.Math.Linear(this.root.scale, targetDepthScale, Math.min(1, dt * 6)));

    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.hitTilt = Phaser.Math.Linear(this.hitTilt, 0, Math.min(1, dt * 10));
    const bodyAlpha = this.hitFlashTimer > 0 ? 0.68 : 1;
    this.bodySprite.alpha = bodyAlpha;
    if (this.meshRig) {
      this.meshRig.mesh.alpha = bodyAlpha;
      this.meshRig.update(dt, timeSec, this.aiState, this.phase);
    }

    if (this.puppetHead && this.persona.puppet) {
      const targetHead =
        this.hitFlashTimer > 0 || this.aiState === 'STAGGERED'
          ? this.persona.puppet.headHitTexture
          : this.aiState === 'REFLECT_SHIELD' || this.aiState.startsWith('WINDUP')
            ? this.persona.puppet.headAngryTexture
            : this.persona.puppet.headIdleTexture;
      if (this.puppetHead.texture.key !== targetHead && this.scene.textures.exists(targetHead)) {
        this.puppetHead.setTexture(targetHead);
        this.puppetHead.setDisplaySize(98, 98);
      }
      this.puppetHead.angle = Math.sin(timeSec * 2.8) * 2.5 + this.hitTilt * 45;
    }

    this.speechTimer -= dt;
    if (this.speechTimer <= 0) {
      this.speechContainer.setVisible(false);
    }

    this.drawCapeAndAura(timeSec);
    this.updateOverheadHud();

    // 部位旋轉與損毀冒煙（依 root.scale 同步更新世界座標）
    const rScale = this.root.scale;
    for (const part of this.parts) {
      part.worldX = this.root.x + part.container.x * rScale;
      part.worldY = this.root.y + part.container.y * rScale;
      part.glowRing.clear();

      if (part.id === 'rightPart' && !part.destroyed) {
        part.sprite.rotation += dt * (this.aiState === 'WINDUP_MAGIC' ? 5.5 : 1.4);
      }
      if (part.destroyed) {
        part.container.alpha = 0.32;
        part.container.rotation = part.id === 'leftPart' ? -0.25 : 0.25;
      }
    }

    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.smokeTimer = 0.24;
      for (const part of this.parts) {
        if (part.destroyed) this.spawnSmokePuff(part.worldX, part.worldY);
      }
    }

    // 小氣 CEO 專屬：右部位「畫大餅投影機」存活時定時回血
    if (this.persona.specialMechanic === 'ceoVaultHeal' && !this.parts[1].destroyed && this.aiState !== 'STAGGERED') {
      this.ceoHealTimer -= dt;
      if (this.ceoHealTimer <= 0) {
        this.ceoHealTimer = 5.0;
        this.hp = Math.min(this.maxHp, this.hp + 65);
        this.setSpeech('畫大餅回血 +65 HP！', 2.0);
      }
    }

    if (this.aiState === 'STAGGERED') {
      this.stateTimer -= dt;
      this.bodyContainer.y = Phaser.Math.Linear(this.bodyContainer.y, 18, Math.min(1, dt * 8));
      this.bodyContainer.rotation = Math.sin(timeSec * 18) * 0.07;
      this.leftArm.rotation = 0.55;
      this.rightArm.rotation = -0.55;
      if (this.stateTimer <= 0) {
        this.posture = 0;
        this.aiState = 'PATROL';
        this.actionCooldown = 1.2;
      }
      return;
    }

    if (this.aiState === 'REFLECT_SHIELD') {
      this.stateTimer -= dt;
      this.bodyContainer.y = -6;
      if (this.stateTimer <= 0) {
        this.aiState = 'PATROL';
        this.actionCooldown = 1.6;
      }
      return;
    }

    if (this.coreExposedTimer > 0) {
      this.coreExposedTimer = Math.max(0, this.coreExposedTimer - dt);
      this.coreGfx.setVisible(true);
      const pulse = 1 + Math.sin(timeSec * 14) * 0.12;
      this.coreGfx.setScale(pulse);
      if (
        this.coreExposedTimer === 0 &&
        (this.persona.specialMechanic === 'jiangshiYoung' || this.persona.specialMechanic === 'girlfriendReflect')
      ) {
        const shieldPart = this.parts[0];
        shieldPart.destroyed = false;
        shieldPart.hp = shieldPart.maxHp;
        shieldPart.hpFill.width = 50;
        shieldPart.sprite.setAlpha(1);
        shieldPart.sprite.clearTint();
        this.setSpeech(
          this.persona.specialMechanic === 'girlfriendReflect'
            ? '哼！我才沒有原諒你！(護甲閉合)'
            : '陰氣重聚！鎮屍黃符重新閉合！',
          2.2
        );
      }
    } else {
      this.coreGfx.setVisible(false);
    }

    const breatheSpeed = this.phase === 3 ? 5.2 : 3.4;
    const breathe = 1 + Math.sin(timeSec * breatheSpeed) * 0.024;
    const leanAngle = this.aiState === 'PATROL' ? Math.sign(this.vx) * 0.045 : 0;
    this.bodyContainer.setScale(breathe, 2 - breathe);
    this.bodyContainer.y = Phaser.Math.Linear(this.bodyContainer.y, 0, Math.min(1, dt * 8));
    this.bodyContainer.rotation = this.hitTilt + leanAngle;

    if (this.puppetHead) {
      this.puppetHead.y = -108 + Math.sin((timeSec - 0.18) * breatheSpeed) * 3.5;
    }

    const armLag = this.aiState === 'PATROL' ? -Math.sign(this.vx) * 0.07 : 0;
    const armSwing =
      this.persona.specialMechanic === 'jiangshiYoung'
        ? Math.sin((timeSec - 0.15) * 4.8) * 0.08
        : Math.sin((timeSec - 0.18) * 3.2) * 0.14;
    this.leftArm.rotation = armSwing + armLag;
    this.rightArm.rotation = -armSwing + armLag;

    const walkStep = Math.sin(timeSec * 5.2);
    this.leftLeg.y = 72 + Math.max(0, walkStep) * -7;
    this.rightLeg.y = 72 + Math.max(0, -walkStep) * -7;
    this.leftLeg.rotation = walkStep * 0.08;
    this.rightLeg.rotation = -walkStep * 0.08;

    if (this.aiState === 'PATROL') {
      const baseSpeed = this.persona.specialMechanic === 'colleagueDecoy' ? 165 : this.persona.specialMechanic === 'jiangshiYoung' ? 98 : 112;
      const speedMult = this.phase === 2 ? 1.35 : 1.0;
      this.root.x += Math.sign(this.vx) * baseSpeed * speedMult * dt;
      this.root.y =
        this.persona.specialMechanic === 'jiangshiYoung'
          ? this.baseY - Math.abs(Math.sin(timeSec * 4.8)) * 26
          : this.baseY + Math.sin(timeSec * 2.4) * 8;

      if (this.root.x < minX) {
        this.root.x = minX;
        this.vx = Math.abs(this.vx);
      } else if (this.root.x > maxX) {
        this.root.x = maxX;
        this.vx = -Math.abs(this.vx);
      }

      this.actionCooldown -= dt;
      if (this.actionCooldown <= 0) {
        this.chooseNextAttack(playerCoverDuration);
      }
    } else if (this.aiState === 'WINDUP_MISSILE') {
      this.stateTimer -= dt;
      const left = this.parts[0];
      left.glowRing.lineStyle(3, 0xef4444, 0.9);
      left.glowRing.strokeCircle(0, 0, 32 + Math.sin(timeSec * 24) * 4);
      this.leftArm.rotation = 0.75;
      if (this.stateTimer <= 0) {
        this.callbacks.onFireMissiles(left.worldX, left.worldY);
        this.aiState = 'PATROL';
        this.actionCooldown = this.phase === 2 ? 1.5 : 2.1;
      }
    } else if (this.aiState === 'WINDUP_MAGIC') {
      this.stateTimer -= dt;
      const right = this.parts[1];
      right.glowRing.lineStyle(3, 0x38bdf8, 0.92);
      right.glowRing.strokeCircle(0, 0, 30 + Math.sin(timeSec * 26) * 4);
      // 施法起手勢：右臂高舉蓄力＋微前傾＋法陣脈衝
      this.rightArm.rotation = -1.35 + Math.sin(timeSec * 20) * 0.08;
      this.leftArm.rotation = 0.35;
      this.bodyContainer.y = -6 + Math.sin(timeSec * 18) * 2;
      this.bodyContainer.rotation = 0.06;
      if (this.stateTimer <= 0) {
        const drainSp = this.persona.specialMechanic === 'hrSealSp';
        this.callbacks.onFireMagic(right.worldX, right.worldY, drainSp);
        this.hitTilt = -0.1; // 施法出手瞬間的微幅後座力
        this.aiState = 'PATROL';
        this.actionCooldown = this.phase === 2 ? 1.4 : 2.0;
      }
    } else if (this.aiState === 'WINDUP_HEAVY_PIERCE') {
      this.stateTimer -= dt;
      this.bodyContainer.rotation = -0.14 + Math.sin(timeSec * 30) * 0.03;
      this.bodyContainer.y = -10;
      this.leftArm.rotation = 1.25;
      this.rightArm.rotation = -1.25;
      this.auraGraphics.clear();
      this.auraGraphics.lineStyle(4, 0xfacc15, 0.85);
      this.auraGraphics.strokeCircle(0, -18, 42 + Math.sin(timeSec * 24) * 8);
      if (this.stateTimer <= 0) {
        this.auraGraphics.clear();
        this.callbacks.onFireHeavyPierce(this.root.x, this.root.y - 16);
        this.aiState = 'PATROL';
        this.actionCooldown = 2.2;
      }
    }
  }

  private chooseNextAttack(playerCoverDuration: number): void {
    const leftAlive = !this.parts[0].destroyed;
    const rightAlive = !this.parts[1].destroyed;

    if (Math.random() < 0.72) {
      const q = this.persona.quotes[Math.floor(Math.random() * this.persona.quotes.length)];
      this.setSpeech(q, 2.4);
    }

    // 玩家龜在掩體超過 2.8 秒，優先插入點名破掩體重擊
    if (playerCoverDuration > 2.8 && Math.random() < 0.75) {
      this.aiState = 'WINDUP_HEAVY_PIERCE';
      this.stateTimer = this.phase >= 3 ? 0.95 : 1.15;
      this.callbacks.onTelegraphBanner(`⚠️ ${this.persona.title}蓄力【破掩體重擊】！準備彈反或閃避！`);
      return;
    }

    // 時間軸劇本 AI + 部位封鎖判定
    const step = this.scriptTimeline[this.scriptIndex % this.scriptTimeline.length];
    this.scriptIndex++;

    if (step === 'SALVO') {
      if (leftAlive) {
        this.aiState = 'WINDUP_MISSILE';
        this.stateTimer = this.phase >= 2 ? 0.55 : 0.65;
      } else {
        this.setSpeech(`${this.parts[0].name}已毀，齊射封鎖！`, 1.8);
        this.actionCooldown = 0.9;
      }
      return;
    }

    if (step === 'MAGIC') {
      if (rightAlive) {
        this.aiState = 'WINDUP_MAGIC';
        this.stateTimer = this.phase >= 2 ? 0.5 : 0.6;
      } else {
        this.setSpeech(`${this.parts[1].name}已毀，施法封鎖！`, 1.8);
        this.actionCooldown = 0.9;
      }
      return;
    }

    if (step === 'SPECIAL') {
      if (this.persona.specialMechanic === 'girlfriendReflect') {
        this.aiState = 'REFLECT_SHIELD';
        this.stateTimer = 2.8;
        this.setSpeech('現在別跟我說話！(反傷護盾)', 2.8);
        this.callbacks.onTelegraphBanner('💔 傲嬌女友開啟【冷戰反傷護盾】！停火 2.8 秒！');
        return;
      }
      if (this.persona.specialMechanic === 'hrSealSp' && rightAlive) {
        this.callbacks.onSealWeapon();
      } else if (this.persona.specialMechanic === 'colleagueDecoy') {
        this.callbacks.onSpawnDecoy(this.root.x + (Math.random() < 0.5 ? -180 : 180), this.root.y + 10);
      } else if (this.persona.specialMechanic === 'blueCampaign' && rightAlive) {
        this.setSpeech('政見藍圖全開！(連發壓制)', 2.2);
        this.callbacks.onFireMagic(this.parts[1].worldX, this.parts[1].worldY, false);
      } else if (this.persona.specialMechanic === 'greenRally' && leftAlive) {
        this.setSpeech('現場大聲公全開！(音波連彈)', 2.2);
        this.callbacks.onFireMagic(this.parts[0].worldX, this.parts[0].worldY, false);
      }
      this.actionCooldown = 1.3;
      return;
    }

    // HEAVY_PIERCE
    this.aiState = 'WINDUP_HEAVY_PIERCE';
    this.stateTimer = this.phase >= 3 ? 0.95 : 1.15;
    this.callbacks.onTelegraphBanner(`⚠️ ${this.persona.title}蓄力【破掩體重擊】！準備彈反或閃避！`);
  }

  private drawCapeAndAura(timeSec: number): void {
    this.auraGraphics.clear();
    this.capeGraphics.clear();

    if (this.aiState === 'REFLECT_SHIELD') {
      this.auraGraphics.lineStyle(5, 0xf43f5e, 0.9);
      this.auraGraphics.strokeCircle(0, -10, 118 + Math.sin(timeSec * 14) * 6);
    } else if (this.aiState === 'STAGGERED') {
      this.auraGraphics.lineStyle(3.5, 0xfacc15, 0.85);
      this.auraGraphics.strokeEllipse(0, 118, 150, 32);
    } else if (this.phase === 2) {
      const pulse = 0.4 + Math.sin(timeSec * 6) * 0.15;
      this.auraGraphics.lineStyle(3, this.persona.accentColor, pulse);
      this.auraGraphics.strokeEllipse(0, 118, 165, 34);
    } else {
      this.auraGraphics.fillStyle(0x000000, 0.45);
      this.auraGraphics.fillEllipse(0, 118, 130, 26);
    }

    const sway = Math.sin(timeSec * 4.5) * 14;
    this.capeGraphics.fillStyle(this.phase === 2 ? this.persona.accentColor : this.persona.capeColor, 0.85);
    this.capeGraphics.fillPoints(
      [
        new Phaser.Math.Vector2(-40, -45),
        new Phaser.Math.Vector2(40, -45),
        new Phaser.Math.Vector2(66 + sway, 88),
        new Phaser.Math.Vector2(sway * 0.5, 96),
        new Phaser.Math.Vector2(-66 + sway, 88),
      ],
      true
    );
  }

  private spawnSmokePuff(x: number, y: number): void {
    const puff = this.scene.add.circle(x + (Math.random() - 0.5) * 12, y, 6, 0x52525b, 0.65);
    this.scene.tweens.add({
      targets: puff,
      y: y - 30,
      scale: 2.0,
      alpha: 0,
      duration: 480,
      onComplete: () => puff.destroy(),
    });
  }

  public applyDamage(amount: number, hitX: number, postureGain = 0, hitY?: number): { actualDamage: number; staggeredNow: boolean } {
    if (this.aiState === 'DEFEATED') return { actualDamage: 0, staggeredNow: false };

    if (this.aiState === 'REFLECT_SHIELD') {
      this.callbacks.onReflectPenalty(8);
      return { actualDamage: 0, staggeredNow: false };
    }

    // 外層護甲/部位未破壞前減傷（CEO 35%、傲嬌女友面子護甲 35%、年輕殭屍黃符 30%）
    const vaultArmor =
      (this.persona.specialMechanic === 'ceoVaultHeal' || this.persona.specialMechanic === 'girlfriendReflect') &&
      !this.parts[0].destroyed
        ? 0.65
        : this.persona.specialMechanic === 'jiangshiYoung' && !this.parts[0].destroyed
          ? 0.7
          : 1.0;
    const isCoreHit = this.coreExposedTimer > 0 && Math.abs(hitX - this.root.x) <= 44 * this.root.scale;
    const coreMult = isCoreHit ? 2.0 : 1.0;
    const mult = (this.aiState === 'STAGGERED' ? 1.8 : 1.0) * vaultArmor * coreMult;
    const actualDamage = Math.round(amount * mult);
    this.hp = Math.max(0, this.hp - actualDamage);
    this.hitFlashTimer = 0.08;
    this.hitTilt = hitX >= this.root.x ? -0.09 : 0.09;

    if (this.meshRig) {
      const invScale = 1 / Math.max(0.2, this.root.scale);
      const lx = (hitX - this.root.x) * invScale;
      const ly = ((hitY ?? this.root.y) - this.root.y) * invScale;
      this.meshRig.triggerImpact(lx, ly, Math.min(1.5, 0.55 + actualDamage / 90));
    }

    if (Math.random() < 0.14) {
      this.setSpeech(this.persona.hitQuotes[Math.floor(Math.random() * this.persona.hitQuotes.length)], 1.8);
    }

    let staggeredNow = false;
    if (postureGain > 0 && this.aiState !== 'STAGGERED') {
      this.posture = Math.min(this.maxPosture, this.posture + postureGain);
      if (this.posture >= this.maxPosture) {
        this.triggerStagger(3.6);
        staggeredNow = true;
      }
    }

    if (!this.phase2Triggered && this.hp > 0 && this.hp <= this.maxHp * 0.6) {
      this.phase2Triggered = true;
      this.phase = 2;
      this.callbacks.onPhase2Trigger();
    }

    if (!this.phase3Triggered && this.hp > 0 && this.hp <= this.maxHp * 0.2) {
      this.phase3Triggered = true;
      this.phase = 3;
      this.setSpeech('最後一條血！全力暴走!!', 2.6);
      this.callbacks.onPhase2Trigger();
    }

    if (this.hp <= 0) {
      this.aiState = 'DEFEATED';
      this.scene.tweens.add({
        targets: this.root,
        y: this.root.y + 50,
        angle: 14,
        alpha: 0.25,
        duration: 700,
      });
    }

    return { actualDamage, staggeredNow };
  }

  public damagePart(part: BossPart, amount: number): boolean {
    if (part.destroyed || this.aiState === 'DEFEATED') return false;
    part.hp = Math.max(0, part.hp - amount);
    part.hpFill.width = 50 * (part.hp / part.maxHp);

    if (part.hp <= 0) {
      part.destroyed = true;
      if (this.persona.specialMechanic === 'jiangshiYoung' || this.persona.specialMechanic === 'girlfriendReflect') {
        this.coreExposedTimer = 7.0;
        this.setSpeech(
          this.persona.specialMechanic === 'girlfriendReflect'
            ? '被、被看穿真心了?! 才沒有咧!!'
            : '護符破了?! 快護住屍丹!!',
          2.4
        );
      }
      this.applyDamage(120, part.worldX, 35);
      return true;
    }
    return false;
  }

  public triggerStagger(durationSec: number): void {
    this.aiState = 'STAGGERED';
    this.stateTimer = durationSec;
    this.posture = this.maxPosture;
    this.callbacks.onPostureBreak();
  }
}
