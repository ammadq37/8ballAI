import { TABLE } from '../physics/engine';
import { ballDef } from '../physics/balls';
import { predictShot } from './aim';
import type { ClothDesign, CueDesign } from '../data/cosmetics';

export interface RenderState {
  cloth: ClothDesign;
  cue: CueDesign;
  cueBallPos: { x: number; y: number };
  aimAngle: number; // radians, direction cue will shoot
  power: number; // 0..1
  spinX: number; // -1..1 (side spin)
  spinY: number; // -1..1 (top/back spin)
  showCue: boolean;
  ballInHand: boolean;
  ballPositions: Map<number, { x: number; y: number; angle: number }>;
  pocketedIds: Set<number>;
}

// Canvas is larger than table to show rails and pockets
const PAD = TABLE.rail + 30;
export const CANVAS_W = TABLE.width + PAD * 2;
export const CANVAS_H = TABLE.height + PAD * 2;

// Convert table coords (0..W, 0..H) to canvas coords
export function toCanvas(x: number, y: number): { x: number; y: number } {
  return { x: x + PAD, y: y + PAD };
}

export function fromCanvas(cx: number, cy: number): { x: number; y: number } {
  return { x: cx - PAD, y: cy - PAD };
}

function shadeColor(hex: string, amt: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amt));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function renderTable(ctx: CanvasRenderingContext2D, cloth: ClothDesign): void {
  const { width: W, height: H, rail: R, pocketRadius: PR } = TABLE;
  const p = toCanvas(0, 0);

  // Outer rail (wood)
  const railGrad = ctx.createLinearGradient(p.x - R, p.y - R, p.x + W + R, p.y + H + R);
  railGrad.addColorStop(0, '#3a2410');
  railGrad.addColorStop(0.5, '#5a3a18');
  railGrad.addColorStop(1, '#2a1a0a');
  ctx.fillStyle = railGrad;
  roundRect(ctx, p.x - R, p.y - R, W + R * 2, H + R * 2, 18);
  ctx.fill();

  // Rail inner trim
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 3;
  roundRect(ctx, p.x - R + 6, p.y - R + 6, W + R * 2 - 12, H + R * 2 - 12, 12);
  ctx.stroke();

  // Playing surface (cloth)
  const clothGrad = ctx.createRadialGradient(
    p.x + W / 2, p.y + H / 2, 50,
    p.x + W / 2, p.y + H / 2, Math.max(W, H) * 0.7,
  );
  clothGrad.addColorStop(0, cloth.accentColor);
  clothGrad.addColorStop(1, cloth.color);
  ctx.fillStyle = clothGrad;
  ctx.fillRect(p.x, p.y, W, H);

  // Felt noise texture
  if (cloth.feltNoise > 0) {
    ctx.save();
    ctx.globalAlpha = cloth.feltNoise * 0.15;
    for (let i = 0; i < 2000; i++) {
      const nx = p.x + Math.random() * W;
      const ny = p.y + Math.random() * H;
      ctx.fillStyle = Math.random() > 0.5 ? '#ffffff' : '#000000';
      ctx.fillRect(nx, ny, 1.5, 1.5);
    }
    ctx.restore();
  }

  // Head string line (quarter line)
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(p.x + W * 0.25, p.y);
  ctx.lineTo(p.x + W * 0.25, p.y + H);
  ctx.stroke();

  // Foot spot
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath();
  ctx.arc(p.x + W * 0.75, p.y + H / 2, 3, 0, Math.PI * 2);
  ctx.fill();

  // Pockets
  const pockets = [
    { x: 0, y: 0 }, { x: W, y: 0 }, { x: 0, y: H }, { x: W, y: H },
    { x: W / 2, y: 0 }, { x: W / 2, y: H },
  ];
  for (const pk of pockets) {
    const c = toCanvas(pk.x, pk.y);
    // Pocket shadow
    const grad = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, PR);
    grad.addColorStop(0, '#000000');
    grad.addColorStop(0.7, '#0a0a0a');
    grad.addColorStop(1, '#1a1a1a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, PR, 0, Math.PI * 2);
    ctx.fill();
    // Pocket rim
    ctx.strokeStyle = '#1a0f05';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, PR, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderBall(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, angle = 0): void {
  const def = ballDef(id);
  const c = toCanvas(x, y);
  const R = TABLE.ballRadius;

  // Shadow (does not rotate with the ball)
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(c.x + 2, c.y + 3, R, R * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ball body rotates by its physical angle so spin is visible
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);

  if (id === 0) {
    // Cue ball - white with subtle shading and a red dot so spin is visible
    const grad = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#e8e8e8');
    grad.addColorStop(1, '#c8c8c8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c83232';
    ctx.beginPath();
    ctx.arc(R * 0.45, 0, R * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.stripe) {
    // Stripe ball: white base with colored stripe band
    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    // Stripe band
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = def.color;
    ctx.fillRect(-R, -R * 0.45, R * 2, R * 0.9);
    ctx.restore();
    // Outline
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Solid ball
    const grad = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
    grad.addColorStop(0, shadeColor(def.color, 60));
    grad.addColorStop(0.6, def.color);
    grad.addColorStop(1, shadeColor(def.color, -50));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
  }

  // Number circle (rotates with the ball)
  if (id !== 0) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#141414';
    ctx.font = `bold ${Math.floor(R * 0.55)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(id), 0, 0.5);
  }

  ctx.restore();

  // Specular highlight stays fixed — the light source does not rotate
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(c.x - R * 0.35, c.y - R * 0.35, R * 0.22, R * 0.15, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

export function renderCue(ctx: CanvasRenderingContext2D, state: RenderState): void {
  if (!state.showCue) return;
  const c = toCanvas(state.cueBallPos.x, state.cueBallPos.y);
  const R = TABLE.ballRadius;
  const angle = state.aimAngle;
  const power = state.power;

  // Cue length and pullback based on power
  const cueLength = 260;
  const pullback = 20 + power * 60;
  const tipDist = R + 6 + pullback;

  const tipX = c.x - Math.cos(angle) * tipDist;
  const tipY = c.y - Math.sin(angle) * tipDist;
  const buttX = tipX - Math.cos(angle) * cueLength;
  const buttY = tipY - Math.sin(angle) * cueLength;

  const cue = state.cue;

  // Cue shaft (tapered)
  const shaftGrad = ctx.createLinearGradient(tipX, tipY, buttX, buttY);
  shaftGrad.addColorStop(0, cue.shaftColor);
  shaftGrad.addColorStop(1, shadeColor(cue.shaftColor, -30));
  ctx.strokeStyle = shaftGrad;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(buttX, buttY);
  ctx.stroke();

  // Butt section (thicker, rear 40%)
  const midX = tipX - Math.cos(angle) * cueLength * 0.6;
  const midY = tipY - Math.sin(angle) * cueLength * 0.6;
  ctx.strokeStyle = cue.buttColor;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(midX, midY);
  ctx.lineTo(buttX, buttY);
  ctx.stroke();

  // Wrap section
  const wrapStartX = tipX - Math.cos(angle) * cueLength * 0.55;
  const wrapStartY = tipY - Math.sin(angle) * cueLength * 0.55;
  const wrapEndX = tipX - Math.cos(angle) * cueLength * 0.75;
  const wrapEndY = tipY - Math.sin(angle) * cueLength * 0.75;
  ctx.strokeStyle = cue.wrapColor;
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(wrapStartX, wrapStartY);
  ctx.lineTo(wrapEndX, wrapEndY);
  ctx.stroke();

  // Pattern decorations on butt
  if (cue.pattern !== 'solid') {
    drawCuePattern(ctx, cue, tipX, tipY, angle, cueLength);
  }

  // Tip
  ctx.fillStyle = cue.tipColor;
  ctx.beginPath();
  ctx.arc(tipX, tipY, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Aim guide line (dashed) showing direction — extended, and shortened to
  // the contact point when an object ball is in the path
  const balls = [...state.ballPositions.entries()].map(([id, p]) => ({ id, x: p.x, y: p.y }));
  const prediction = predictShot(state.cueBallPos.x, state.cueBallPos.y, angle, balls);
  const aimLength = prediction ? prediction.hitDist : 500;

  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.15 + power * 0.25})`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(c.x + Math.cos(angle) * (R + 4), c.y + Math.sin(angle) * (R + 4));
  ctx.lineTo(c.x + Math.cos(angle) * aimLength, c.y + Math.sin(angle) * aimLength);
  ctx.stroke();
  ctx.restore();

  // Shot prediction: where the struck ball and the cue ball will go
  if (prediction) {
    const contact = toCanvas(prediction.contactX, prediction.contactY);
    const hitBall = balls.find((b) => b.id === prediction.hitId);
    if (hitBall) {
      const obj = toCanvas(hitBall.x, hitBall.y);
      // Object ball direction (line of centers at contact)
      ctx.save();
      ctx.strokeStyle = 'rgba(255,215,0,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(obj.x + prediction.objectDirX * R, obj.y + prediction.objectDirY * R);
      ctx.lineTo(obj.x + prediction.objectDirX * (R + 60), obj.y + prediction.objectDirY * (R + 60));
      ctx.stroke();
      ctx.restore();
    }
    // Ghost cue ball at contact + cue ball deflection direction (tangent)
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(contact.x, contact.y, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(102,170,255,0.85)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(contact.x + prediction.cueDirX * R, contact.y + prediction.cueDirY * R);
    ctx.lineTo(contact.x + prediction.cueDirX * (R + 60), contact.y + prediction.cueDirY * (R + 60));
    ctx.stroke();
    ctx.restore();
  }

  // Power indicator arc around cue ball
  if (power > 0.01) {
    ctx.save();
    ctx.strokeStyle = power > 0.8 ? '#ff4444' : power > 0.5 ? '#ffaa22' : '#44ff88';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R + 10, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCuePattern(
  ctx: CanvasRenderingContext2D,
  cue: CueDesign,
  tipX: number,
  tipY: number,
  angle: number,
  cueLength: number,
): void {
  const buttStart = 0.6; // fraction along cue where butt begins

  ctx.save();
  ctx.strokeStyle = cue.pattern === 'gold' ? '#ffd700' : shadeColor(cue.buttColor, 40);
  ctx.lineWidth = 2;

  if (cue.pattern === 'stripes') {
    for (let i = 1; i <= 3; i++) {
      const t = buttStart + (1 - buttStart) * (i / 4);
      const px = tipX - Math.cos(angle) * cueLength * t;
      const py = tipY - Math.sin(angle) * cueLength * t;
      ctx.beginPath();
      ctx.moveTo(px - Math.sin(angle) * 4, py + Math.cos(angle) * 4);
      ctx.lineTo(px + Math.sin(angle) * 4, py - Math.cos(angle) * 4);
      ctx.stroke();
    }
  } else if (cue.pattern === 'flame' || cue.pattern === 'gold') {
    // Zigzag flame pattern
    ctx.beginPath();
    const segs = 6;
    for (let i = 0; i <= segs; i++) {
      const t = buttStart + (1 - buttStart) * (i / segs);
      const px = tipX - Math.cos(angle) * cueLength * t;
      const py = tipY - Math.sin(angle) * cueLength * t;
      const off = (i % 2 === 0 ? 1 : -1) * 3;
      const ox = px - Math.sin(angle) * off;
      const oy = py + Math.cos(angle) * off;
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
    }
    ctx.stroke();
  } else if (cue.pattern === 'camo') {
    // Random blobs
    ctx.fillStyle = shadeColor(cue.buttColor, 30);
    for (let i = 0; i < 5; i++) {
      const t = buttStart + (1 - buttStart) * (i / 5) + 0.03;
      const px = tipX - Math.cos(angle) * cueLength * t;
      const py = tipY - Math.sin(angle) * cueLength * t;
      ctx.beginPath();
      ctx.ellipse(px, py, 3, 2, angle, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Spin indicator widget drawn near cue ball */
export function renderSpinWidget(
  ctx: CanvasRenderingContext2D,
  cueBallPos: { x: number; y: number },
  spinX: number,
  spinY: number,
  visible: boolean,
): void {
  if (!visible) return;
  const c = toCanvas(cueBallPos.x, cueBallPos.y);
  const R = TABLE.ballRadius + 18;
  const wx = c.x + R + 30;
  const wy = c.y;

  // Widget background circle
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.arc(wx, wy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Crosshair
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.moveTo(wx - 22, wy); ctx.lineTo(wx + 22, wy);
  ctx.moveTo(wx, wy - 22); ctx.lineTo(wx, wy + 22);
  ctx.stroke();

  // Spin dot
  const dx = spinX * 16;
  const dy = spinY * 16;
  ctx.fillStyle = '#ff4444';
  ctx.beginPath();
  ctx.arc(wx + dx, wy + dy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.stroke();
}
