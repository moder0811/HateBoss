import Phaser from 'phaser';
import type { BossAiState } from './BossEntity';

interface BoundVertex {
  vertex: Phaser.Geom.Mesh.Vertex;
  /** 歸一化座標 u ∈ [0, 1], v ∈ [0, 1]（v=0 為頂端，v=1 為底端） */
  u: number;
  v: number;
  /** 原始網格本地座標 */
  baseX: number;
  baseY: number;
}

interface ImpactRipple {
  /** 歸一化受擊點 u, v ∈ [0, 1] */
  u: number;
  v: number;
  /** 受擊方向與強度 */
  dirX: number;
  strength: number;
  elapsed: number;
}

const smoothstep = (value: number): number => {
  const v = Math.max(0, Math.min(1, value));
  return v * v * (3 - 2 * v);
};

const rotate2D = (x: number, y: number, cx: number, cy: number, angle: number): { x: number; y: number } => {
  const dx = x - cx;
  const dy = y - cy;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: cx + c * dx - s * dy, y: cy + s * dx + c * dy };
};

/**
 * 即時 2D 頂點蒙皮變形與受擊阻尼波系統 (WebGL Phaser.GameObjects.Mesh)
 *
 * 📌 功能意圖：
 * - 將單張 Boss 立繪切分為 14×18 網格，於 WebGL 即時計算肩臂抬舉、軀幹前傾、
 *   衣擺滯後與呼吸起伏，讓無拆件的全身立繪也能展現大動作張力。
 * - 結合阻尼正弦波 (`sin(t * 21) * exp(-t * 4.5)`)，在玩家命中的精確部位產生
 *   局部像素級彈性凹陷與回彈，強化射擊打擊感。
 */
export class BossMeshRig {
  public readonly mesh: Phaser.GameObjects.Mesh;
  private readonly bound: BoundVertex[] = [];
  private readonly texW: number;
  private readonly texH: number;
  private readonly ripples: ImpactRipple[] = [];

  private curLeftArm = 0;
  private curRightArm = 0;
  private curLean = 0;
  private curCrouch = 0;

  constructor(scene: Phaser.Scene, textureKey: string, displayScale: number) {
    const tex = scene.textures.get(textureKey);
    const src = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    this.texW = src.width || 512;
    this.texH = src.height || 512;

    const cols = 14;
    const rows = 18;
    const points: number[] = [];
    const uv: number[] = [];
    const indices: number[] = [];

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        // Centered ortho space: x ∈ [-texW/2, texW/2], y ∈ [-texH/2, texH/2] (Y-up)
        const px = (u - 0.5) * this.texW;
        const py = (0.5 - v) * this.texH;
        points.push(px, py);
        uv.push(u, v);
      }
    }

    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * stride + c;
        const b = a + stride;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }

    this.mesh = scene.add.mesh(0, -4, textureKey);
    this.mesh.setSize(this.texW, this.texH);
    this.mesh.setScale(displayScale);
    this.mesh.hideCCW = false;
    this.mesh.setOrtho(this.texW, this.texH);
    this.mesh.addVertices(points, uv, indices);
    this.mesh.ignoreDirtyCache = true;

    let idx = 0;
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const vertex = this.mesh.vertices[idx++];
        this.bound.push({
          vertex,
          u,
          v,
          baseX: vertex.x,
          baseY: vertex.y,
        });
      }
    }
  }

  /**
   * 觸發局部受擊彈性波（將世界/容器相對偏移轉換為 UV 受擊點）
   */
  public triggerImpact(localOffsetX: number, localOffsetY: number, strength = 1): void {
    const scaledW = this.texW * this.mesh.scaleX;
    const scaledH = this.texH * this.mesh.scaleY;
    const u = Math.max(0.1, Math.min(0.9, 0.5 + localOffsetX / Math.max(1, scaledW)));
    const v = Math.max(0.1, Math.min(0.9, 0.5 + localOffsetY / Math.max(1, scaledH)));

    if (this.ripples.length >= 4) {
      this.ripples.shift();
    }
    this.ripples.push({
      u,
      v,
      dirX: localOffsetX >= 0 ? 1 : -1,
      strength: Math.max(0.4, Math.min(1.6, strength)),
      elapsed: 0,
    });
  }

  public update(dt: number, timeSec: number, aiState: BossAiState, phase: 1 | 2 | 3): void {
    // 更新受擊阻尼波生命週期
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].elapsed += dt;
      if (this.ripples[i].elapsed >= 0.56) {
        this.ripples.splice(i, 1);
      }
    }

    // 依 AI 狀態決定目標大動作姿態
    let targetLeftArm = Math.sin(timeSec * 3.2) * 0.09;
    let targetRightArm = -Math.sin(timeSec * 3.2) * 0.09;
    let targetLean = 0;
    let targetCrouch = 0;

    if (aiState === 'WINDUP_MISSILE') {
      targetLeftArm = 0.42 + Math.sin(timeSec * 18) * 0.05;
      targetLean = -0.06;
    } else if (aiState === 'WINDUP_MAGIC') {
      targetRightArm = -0.48 + Math.sin(timeSec * 20) * 0.06;
      targetLeftArm = 0.16;
      targetLean = 0.07;
    } else if (aiState === 'WINDUP_HEAVY_PIERCE') {
      targetLeftArm = 0.55;
      targetRightArm = -0.55;
      targetLean = -0.11;
      targetCrouch = 0.05;
    } else if (aiState === 'REFLECT_SHIELD') {
      targetLeftArm = 0.28;
      targetRightArm = -0.28;
      targetCrouch = -0.04;
    } else if (aiState === 'STAGGERED') {
      targetLeftArm = -0.25;
      targetRightArm = 0.25;
      targetLean = Math.sin(timeSec * 16) * 0.08;
      targetCrouch = 0.08;
    }

    const lerpRate = Math.min(1, dt * 10);
    this.curLeftArm += (targetLeftArm - this.curLeftArm) * lerpRate;
    this.curRightArm += (targetRightArm - this.curRightArm) * lerpRate;
    this.curLean += (targetLean - this.curLean) * lerpRate;
    this.curCrouch += (targetCrouch - this.curCrouch) * lerpRate;

    const breatheSpeed = phase >= 2 ? 4.8 : 3.4;
    const breatheAmp = phase >= 2 ? 0.022 : 0.014;
    const breathe = Math.sin(timeSec * breatheSpeed) * breatheAmp;
    const hemSway = Math.sin(timeSec * 2.7) * 0.022 * this.texW;

    for (const item of this.bound) {
      const { u, v, baseX, baseY } = item;
      let x = baseX;
      let y = baseY;

      // 1. 軀幹呼吸擴張（胸腹橢圓權重）
      const chestDist = ((u - 0.5) / 0.28) ** 2 + ((v - 0.36) / 0.22) ** 2;
      const chestW = Math.max(0, 1 - chestDist);
      x += (u - 0.5) * this.texW * breathe * chestW * 1.4;
      y += Math.sin(timeSec * breatheSpeed) * this.texH * 0.008 * chestW;

      // 2. 左肩臂分區蒙皮旋轉 (u < 0.36, 0.22 < v < 0.68)
      const leftArmW = smoothstep((0.38 - u) / 0.16) * smoothstep((v - 0.18) / 0.12) * smoothstep((0.72 - v) / 0.16);
      if (leftArmW > 0.001) {
        const pivotX = -0.18 * this.texW;
        const pivotY = 0.22 * this.texH;
        const rot = rotate2D(x, y, pivotX, pivotY, this.curLeftArm);
        x += (rot.x - x) * leftArmW;
        y += (rot.y - y) * leftArmW;
      }

      // 3. 右肩臂分區蒙皮旋轉 (u > 0.64, 0.22 < v < 0.68)
      const rightArmW = smoothstep((u - 0.62) / 0.16) * smoothstep((v - 0.18) / 0.12) * smoothstep((0.72 - v) / 0.16);
      if (rightArmW > 0.001) {
        const pivotX = 0.18 * this.texW;
        const pivotY = 0.22 * this.texH;
        const rot = rotate2D(x, y, pivotX, pivotY, this.curRightArm);
        x += (rot.x - x) * rightArmW;
        y += (rot.y - y) * rightArmW;
      }

      // 4. 整體上半身前傾與蹲伏下壓（底部腳跟 v=1 釘住不動）
      const upperW = smoothstep((0.92 - v) / 0.55);
      if (upperW > 0.001) {
        const leanRot = rotate2D(x, y, 0, -0.35 * this.texH, this.curLean);
        x += (leanRot.x - x) * upperW;
        y += (leanRot.y - y) * upperW - this.curCrouch * this.texH * upperW;
      }

      // 5. 下擺衣袖／披風慣性滯後飄動
      const hemW = smoothstep((v - 0.58) / 0.32) * (1 - smoothstep((v - 0.94) / 0.06));
      x += hemSway * hemW;

      // 6. 局部受擊阻尼波 (Damped Sine Ripple)
      for (const rip of this.ripples) {
        const dist = ((u - rip.u) / 0.22) ** 2 + ((v - rip.v) / 0.22) ** 2;
        if (dist >= 1) continue;
        const w = (1 - dist) ** 2;
        const damped = Math.sin(rip.elapsed * 24) * Math.exp(-rip.elapsed * 5.2);
        const push = damped * rip.strength * w;
        x += rip.dirX * this.texW * 0.025 * push;
        y -= this.texH * 0.022 * push;
      }

      item.vertex.x = x;
      item.vertex.y = y;
    }
  }
}
