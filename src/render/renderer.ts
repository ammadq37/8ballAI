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

// Deterministic pseudo-random for stable wood grain / felt texture
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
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

const POCKETS = [
  { x: 0, y: 0, corner: true },
  { x: TABLE.width, y: 0, corner: true },
  { x: 0, y: TABLE.height, corner: true },
  { x: TABLE.width, y: TABLE.height, corner: true },
  { x: TABLE.width / 2, y: 0, corner: false },
  { x: TABLE.width / 2, y: TABLE.height, corner: false },
];

export function renderTable(ctx: CanvasRenderingContext2D, cloth: ClothDesign): void {
  const { width: W, height: H, rail: R, pocketRadius: PR } = TABLE;
  const p = toCanvas(0, 0);

  // ---- Outer cabinet (dark wood frame) ----
  const cabGrad = ctx.createLinearGradient(p.x - R - 20, p.y - R - 20, p.x + W + R + 20, p.y + H + R + 20);
  cabGrad.addColorStop(0, '#1a0f06');
  cabGrad.addColorStop(0.5, '#2e1c0c');
  cabGrad.addColorStop(1, '#120a04');
  ctx.fillStyle = cabGrad;
  roundRect(ctx, p.x - R - 16, p.y - R - 16, W + R * 2 + 32, H + R * 2 + 32, 22);
  ctx.fill();

  // ---- Wood rail with grain ----
  const railGrad = ctx.createLinearGradient(p.x - R, p.y - R, p.x + W + R, p.y + H + R);
  railGrad.addColorStop(0, '#4a2e14');
  railGrad.addColorStop(0.3, '#6b4420');
  railGrad.addColorStop(0.5, '#7a5228');
  railGrad.addColorStop(0.7, '#5a3a1a');
  railGrad.addColorStop(1, '#3a2410');
  ctx.fillStyle = railGrad;
  roundRect(ctx, p.x - R, p.y - R, W + R * 2, H + R * 2, 16);
  ctx.fill();

  // Wood grain lines (deterministic)
  ctx.save();
  roundRect(ctx, p.x - R, p.y - R, W + R * 2, H + R * 2, 16);
  ctx.clip();
  const rand = seededRandom(42);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 60; i++) {
    const gy = p.y - R + rand() * (H + R * 2);
    ctx.beginPath();
    ctx.moveTo(p.x - R, gy);
    for (let x = 0; x <= W + R * 2; x += 40) {
      ctx.lineTo(p.x - R + x, gy + Math.sin(x * 0.02 + i) * 3 + (rand() - 0.5) * 2);
    }
    ctx.stroke();
  }
  // Subtle highlight sheen on rails
  const sheen = ctx.createLinearGradient(p.x - R, p.y - R, p.x - R, p.y + H + R);
  sheen.addColorStop(0, 'rgba(255,220,160,0.08)');
  sheen.addColorStop(0.5, 'rgba(255,220,160,0.0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.15)');
  ctx.fillStyle = sheen;
  ctx.fillRect(p.x - R, p.y - R, W + R * 2, H + R * 2);
  ctx.restore();

  // Rail inner trim (gold/brass sight line)
  ctx.strokeStyle = '#b8963e';
  ctx.lineWidth = 2;
  roundRect(ctx, p.x - R + 5, p.y - R + 5, W + R * 2 - 10, H + R * 2 - 10, 12);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  roundRect(ctx, p.x - R + 7, p.y - R + 7, W + R * 2 - 14, H + R * 2 - 14, 11);
  ctx.stroke();

  // ---- Diamond sights on rails ----
  drawDiamondSights(ctx, p.x, p.y, W, H, R);

  // ---- Cushion bevels (the rubber part angling down to the cloth) ----
  drawCushions(ctx, p.x, p.y, W, H, cloth);

  // ---- Playing surface (cloth) ----
  const clothGrad = ctx.createRadialGradient(
    p.x + W / 2, p.y + H / 2, 50,
    p.x + W / 2, p.y + H / 2, Math.max(W, H) * 0.75,
  );
  clothGrad.addColorStop(0, cloth.accentColor);
  clothGrad.addColorStop(0.7, cloth.color);
  clothGrad.addColorStop(1, shadeColor(cloth.color, -20));
  ctx.fillStyle = clothGrad;
  ctx.fillRect(p.x, p.y, W, H);

  // Felt noise texture (deterministic, cached pattern)
  if (cloth.feltNoise > 0) {
    ctx.save();
    ctx.globalAlpha = cloth.feltNoise * 0.12;
    const frand = seededRandom(1337);
    for (let i = 0; i < 3000; i++) {
      const nx = p.x + frand() * W;
      const ny = p.y + frand() * H;
      ctx.fillStyle = frand() > 0.5 ? '#ffffff' : '#000000';
      ctx.fillRect(nx, ny, 1.2, 1.2);
    }
    ctx.restore();
  }

  // Cloth inner shadow (vignette on the playing surface)
  const innerShadow = ctx.createRadialGradient(
    p.x + W / 2, p.y + H / 2, Math.min(W, H) * 0.3,
    p.x + W / 2, p.y + H / 2, Math.max(W, H) * 0.65,
  );
  innerShadow.addColorStop(0, 'rgba(0,0,0,0)');
  innerShadow.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = innerShadow;
  ctx.fillRect(p.x, p.y, W, H);

  // Head string line (quarter line)
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(p.x + W * 0.25, p.y);
  ctx.lineTo(p.x + W * 0.25, p.y + H);
  ctx.stroke();

  // Foot spot
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(p.x + W * 0.75, p.y + H / 2, 3, 0, Math.PI * 2);
  ctx.fill();

  // Head spot
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.arc(p.x + W * 0.25, p.y + H / 2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // ---- Pockets with depth ----
  for (const pk of POCKETS) {
    drawPocket(ctx, toCanvas(pk.x, pk.y), PR, pk.corner);
  }
}

function drawDiamondSights(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  W: number,
  H: number,
  R: number,
): void {
  const diamondR = 3.5;
  const inset = R / 2;

  const drawDiamond = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    // Pearl inlay look
    const g = ctx.createRadialGradient(-1, -1, 0.5, 0, 0, diamondR);
    g.addColorStop(0, '#fff8e0');
    g.addColorStop(0.6, '#e8d090');
    g.addColorStop(1, '#a8823a');
    ctx.fillStyle = g;
    ctx.fillRect(-diamondR, -diamondR, diamondR * 2, diamondR * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(-diamondR, -diamondR, diamondR * 2, diamondR * 2);
    ctx.restore();
  };

  // Top & bottom rails: diamonds at 1/8 intervals (skipping pockets)
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue; // side pocket
    const x = px + (W * i) / 8;
    drawDiamond(x, py - inset);
    drawDiamond(x, py + H + inset);
  }
  // Left & right rails: diamonds at 1/4 intervals
  for (let i = 1; i < 4; i++) {
    const y = py + (H * i) / 4;
    drawDiamond(px - inset, y);
    drawDiamond(px + W + inset, y);
  }
}

function drawCushions(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  W: number,
  H: number,
  cloth: ClothDesign,
): void {
  const { pocketRadius: PR } = TABLE;
  const cw = 10; // cushion width
  const cushionColor = shadeColor(cloth.color, -15);
  const cushionDark = shadeColor(cloth.color, -35);

  const segments: { x1: number; y1: number; x2: number; y2: number }[] = [
    // Top rail segments
    { x1: PR, y1: 0, x2: W / 2 - PR, y2: 0 },
    { x1: W / 2 + PR, y1: 0, x2: W - PR, y2: 0 },
    // Bottom rail segments
    { x1: PR, y1: H, x2: W / 2 - PR, y2: H },
    { x1: W / 2 + PR, y1: H, x2: W - PR, y2: H },
    // Left rail
    { x1: 0, y1: PR, x2: 0, y2: H - PR },
    // Right rail
    { x1: W, y1: PR, x2: W, y2: H - PR },
  ];

  for (const seg of segments) {
    const horizontal = seg.y1 === seg.y2;
    const len = horizontal ? seg.x2 - seg.x1 : seg.y2 - seg.y1;
    if (len <= 0) continue;

    ctx.save();
    if (horizontal) {
      const top = seg.y1 === 0;
      const grad = ctx.createLinearGradient(0, top ? py - cw : py + H, 0, top ? py : py + H + cw);
      grad.addColorStop(0, cushionDark);
      grad.addColorStop(1, cushionColor);
      ctx.fillStyle = grad;
      const cy = top ? py - cw : py + H;
      ctx.beginPath();
      // Angled cushion face
      ctx.moveTo(px + seg.x1, top ? py : py + H);
      ctx.lineTo(px + seg.x2, top ? py : py + H);
      ctx.lineTo(px + seg.x2 - 4, cy + (top ? 0 : cw));
      ctx.lineTo(px + seg.x1 + 4, cy + (top ? 0 : cw));
      ctx.closePath();
      ctx.fill();
      // Nose highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + seg.x1, top ? py + 0.5 : py + H - 0.5);
      ctx.lineTo(px + seg.x2, top ? py + 0.5 : py + H - 0.5);
      ctx.stroke();
    } else {
      const left = seg.x1 === 0;
      const grad = ctx.createLinearGradient(left ? px - cw : px + W, 0, left ? px : px + W + cw, 0);
      grad.addColorStop(0, cushionDark);
      grad.addColorStop(1, cushionColor);
      ctx.fillStyle = grad;
      const cx = left ? px - cw : px + W;
      ctx.beginPath();
      ctx.moveTo(left ? px : px + W, py + seg.y1);
      ctx.lineTo(left ? px : px + W, py + seg.y2);
      ctx.lineTo(cx + (left ? 0 : cw), py + seg.y2 - 4);
      ctx.lineTo(cx + (left ? 0 : cw), py + seg.y1 + 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left ? px + 0.5 : px + W - 0.5, py + seg.y1);
      ctx.lineTo(left ? px + 0.5 : px + W - 0.5, py + seg.y2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPocket(
  ctx: CanvasRenderingContext2D,
  c: { x: number; y: number },
  PR: number,
  corner: boolean,
): void {
  const r = corner ? PR * 1.15 : PR;

  // Leather pocket liner (outer ring)
  const linerGrad = ctx.createRadialGradient(c.x, c.y, r * 0.5, c.x, c.y, r * 1.3);
  linerGrad.addColorStop(0, '#1a0f05');
  linerGrad.addColorStop(0.8, '#2a1a0a');
  linerGrad.addColorStop(1, '#3a2510');
  ctx.fillStyle = linerGrad;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r * 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Pocket hole with deep gradient
  const holeGrad = ctx.createRadialGradient(c.x - r * 0.2, c.y - r * 0.2, 1, c.x, c.y, r);
  holeGrad.addColorStop(0, '#000000');
  holeGrad.addColorStop(0.5, '#050505');
  holeGrad.addColorStop(0.85, '#0d0d0d');
  holeGrad.addColorStop(1, '#1a1a1a');
  ctx.fillStyle = holeGrad;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Inner rim highlight (top-left light)
  ctx.strokeStyle = 'rgba(200,160,100,0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r - 1, Math.PI * 0.8, Math.PI * 1.8);
  ctx.stroke();

  // Chrome/brass rim ring
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r + 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r + 3, 0, Math.PI * 2);
  ctx.stroke();
}

export function renderBall(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, angle = 0): void {
  const def = ballDef(id);
  const c = toCanvas(x, y);
  const R = TABLE.ballRadius;

  // Soft drop shadow (does not rotate with the ball)
  const shadowGrad = ctx.createRadialGradient(c.x + 2, c.y + 3, R * 0.2, c.x + 2, c.y + 3, R * 1.1);
  shadowGrad.addColorStop(0, 'rgba(0,0,0,0.4)');
  shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(c.x + 2.5, c.y + 3.5, R * 1.05, R * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ball body rotates by its physical angle so spin is visible
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);

  if (id === 0) {
    drawCueBall(ctx, R);
  } else if (def.stripe) {
    drawStripeBall(ctx, R, def.color, id);
  } else {
    drawSolidBall(ctx, R, def.color, id);
  }

  ctx.restore();

  // Fixed specular highlight — the light source does not rotate
  const specGrad = ctx.createRadialGradient(
    c.x - R * 0.35, c.y - R * 0.4, 0,
    c.x - R * 0.35, c.y - R * 0.4, R * 0.5,
  );
  specGrad.addColorStop(0, 'rgba(255,255,255,0.55)');
  specGrad.addColorStop(0.4, 'rgba(255,255,255,0.15)');
  specGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = specGrad;
  ctx.beginPath();
  ctx.arc(c.x, c.y, R, 0, Math.PI * 2);
  ctx.fill();

  // Subtle rim light on lower-right (bounce light)
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(c.x, c.y, R - 1, Math.PI * 0.1, Math.PI * 0.6);
  ctx.stroke();
}

function drawCueBall(ctx: CanvasRenderingContext2D, R: number): void {
  // Base sphere shading
  const grad = ctx.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.05, 0, 0, R * 1.1);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#f0f0f0');
  grad.addColorStop(0.85, '#d0d0d0');
  grad.addColorStop(1, '#a8a8a8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();

  // Red dots (multiple, so rotation is clearly visible)
  ctx.fillStyle = '#c83232';
  for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
    ctx.beginPath();
    ctx.arc(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, R * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }

  // Edge darkening
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, R - 0.5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawSolidBall(ctx: CanvasRenderingContext2D, R: number, color: string, id: number): void {
  // Base sphere with strong 3D shading
  const grad = ctx.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.05, 0, 0, R * 1.15);
  grad.addColorStop(0, shadeColor(color, 80));
  grad.addColorStop(0.35, shadeColor(color, 30));
  grad.addColorStop(0.7, color);
  grad.addColorStop(1, shadeColor(color, -60));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();

  drawNumberSpot(ctx, R, id, color);

  // Edge darkening for depth
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, R - 0.5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawStripeBall(ctx: CanvasRenderingContext2D, R: number, color: string, id: number): void {
  // White base sphere
  const baseGrad = ctx.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.05, 0, 0, R * 1.15);
  baseGrad.addColorStop(0, '#ffffff');
  baseGrad.addColorStop(0.6, '#f0f0f0');
  baseGrad.addColorStop(1, '#c8c8c8');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();

  // Colored stripe band (clipped to ball)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.clip();
  const stripeGrad = ctx.createLinearGradient(0, -R * 0.5, 0, R * 0.5);
  stripeGrad.addColorStop(0, shadeColor(color, 40));
  stripeGrad.addColorStop(0.5, color);
  stripeGrad.addColorStop(1, shadeColor(color, -40));
  ctx.fillStyle = stripeGrad;
  ctx.fillRect(-R, -R * 0.48, R * 2, R * 0.96);
  ctx.restore();

  drawNumberSpot(ctx, R, id, color);

  // Outline
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, R - 0.5, 0, Math.PI * 2);
  ctx.stroke();
}

function drawNumberSpot(ctx: CanvasRenderingContext2D, R: number, id: number, ballColor: string): void {
  // Number appears on two opposite faces so it's visible as the ball rolls
  for (const flip of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(flip);
    ctx.translate(R * 0.52, 0);

    // White circle
    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Number
    ctx.fillStyle = '#141414';
    ctx.font = `bold ${Math.floor(R * 0.5)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(id), 0, 0.5);
    ctx.restore();
  }
  void ballColor;
}

export function renderCue(ctx: CanvasRenderingContext2D, state: RenderState): void {
  if (!state.showCue) return;
  const c = toCanvas(state.cueBallPos.x, state.cueBallPos.y);
  const R = TABLE.ballRadius;
  const angle = state.aimAngle;
  const power = state.power;

  // Cue length and pullback based on power
  const cueLength = 280;
  const pullback = 16 + power * 70;
  const tipDist = R + 5 + pullback;

  const tipX = c.x - Math.cos(angle) * tipDist;
  const tipY = c.y - Math.sin(angle) * tipDist;
  const buttX = tipX - Math.cos(angle) * cueLength;
  const buttY = tipY - Math.sin(angle) * cueLength;

  const cue = state.cue;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  // Point along the cue at fraction t (0 = tip, 1 = butt)
  const at = (t: number) => ({ x: tipX - cos * cueLength * t, y: tipY - sin * cueLength * t });

  // Cue shadow on the cloth
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tipX + 3, tipY + 4);
  ctx.lineTo(buttX + 3, buttY + 4);
  ctx.stroke();
  ctx.restore();

  // --- Shaft (tapered: thin at tip, thicker toward joint) ---
  // Draw as a filled polygon for a real taper
  const shaftEnd = at(0.62);
  const tipHalfW = 2.2;
  const jointHalfW = 4.2;
  const nx = -sin;
  const ny = cos;

  const shaftGrad = ctx.createLinearGradient(tipX, tipY, shaftEnd.x, shaftEnd.y);
  shaftGrad.addColorStop(0, shadeColor(cue.shaftColor, 20));
  shaftGrad.addColorStop(0.5, cue.shaftColor);
  shaftGrad.addColorStop(1, shadeColor(cue.shaftColor, -25));
  ctx.fillStyle = shaftGrad;
  ctx.beginPath();
  ctx.moveTo(tipX + nx * tipHalfW, tipY + ny * tipHalfW);
  ctx.lineTo(shaftEnd.x + nx * jointHalfW, shaftEnd.y + ny * jointHalfW);
  ctx.lineTo(shaftEnd.x - nx * jointHalfW, shaftEnd.y - ny * jointHalfW);
  ctx.lineTo(tipX - nx * tipHalfW, tipY - ny * tipHalfW);
  ctx.closePath();
  ctx.fill();

  // Shaft center highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tipX + nx * 0.8, tipY + ny * 0.8);
  ctx.lineTo(shaftEnd.x + nx * 1.5, shaftEnd.y + ny * 1.5);
  ctx.stroke();

  // --- Joint collar (metal ring) ---
  const collarA = at(0.60);
  const collarB = at(0.64);
  ctx.strokeStyle = '#c8c8d0';
  ctx.lineWidth = jointHalfW * 2 + 1;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(collarA.x, collarA.y);
  ctx.lineTo(collarB.x, collarB.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(collarA.x + nx * (jointHalfW + 0.5), collarA.y + ny * (jointHalfW + 0.5));
  ctx.lineTo(collarB.x + nx * (jointHalfW + 0.5), collarB.y + ny * (jointHalfW + 0.5));
  ctx.stroke();

  // --- Butt section (thicker, rear 40%) ---
  const buttStart = at(0.64);
  const buttHalfW = 5.5;
  const buttGrad = ctx.createLinearGradient(buttStart.x, buttStart.y, buttX, buttY);
  buttGrad.addColorStop(0, shadeColor(cue.buttColor, 25));
  buttGrad.addColorStop(0.5, cue.buttColor);
  buttGrad.addColorStop(1, shadeColor(cue.buttColor, -35));
  ctx.fillStyle = buttGrad;
  ctx.beginPath();
  ctx.moveTo(buttStart.x + nx * (jointHalfW + 0.5), buttStart.y + ny * (jointHalfW + 0.5));
  ctx.lineTo(buttX + nx * buttHalfW, buttY + ny * buttHalfW);
  ctx.lineTo(buttX - nx * buttHalfW, buttY - ny * buttHalfW);
  ctx.lineTo(buttStart.x - nx * (jointHalfW + 0.5), buttStart.y - ny * (jointHalfW + 0.5));
  ctx.closePath();
  ctx.fill();

  // Butt center highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(buttStart.x + nx * 2, buttStart.y + ny * 2);
  ctx.lineTo(buttX + nx * 2.5, buttY + ny * 2.5);
  ctx.stroke();

  // --- Wrap section (linen wrap over butt) ---
  const wrapA = at(0.68);
  const wrapB = at(0.88);
  ctx.strokeStyle = cue.wrapColor;
  ctx.lineWidth = buttHalfW * 2;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(wrapA.x, wrapA.y);
  ctx.lineTo(wrapB.x, wrapB.y);
  ctx.stroke();
  // Wrap texture lines
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 0.75;
  for (let t = 0.68; t <= 0.88; t += 0.025) {
    const pnt = at(t);
    ctx.beginPath();
    ctx.moveTo(pnt.x + nx * buttHalfW, pnt.y + ny * buttHalfW);
    ctx.lineTo(pnt.x - nx * buttHalfW, pnt.y - ny * buttHalfW);
    ctx.stroke();
  }

  // Pattern decorations on butt
  if (cue.pattern !== 'solid') {
    drawCuePattern(ctx, cue, tipX, tipY, angle, cueLength);
  }

  // --- Bumper (rubber end cap) ---
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(buttX, buttY, buttHalfW, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.arc(buttX - nx * 1.5, buttY - ny * 1.5, buttHalfW * 0.5, 0, Math.PI * 2);
  ctx.fill();

  // --- Ferrule (white ring below tip) ---
  const ferrule = at(0.025);
  ctx.strokeStyle = '#f0f0f0';
  ctx.lineWidth = tipHalfW * 2 + 0.5;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(tipX - cos * 2, tipY - sin * 2);
  ctx.lineTo(ferrule.x, ferrule.y);
  ctx.stroke();

  // --- Tip (leather, slightly domed) ---
  const tipGrad = ctx.createRadialGradient(tipX - 1, tipY - 1, 0.5, tipX, tipY, 3.5);
  tipGrad.addColorStop(0, shadeColor(cue.tipColor, 40));
  tipGrad.addColorStop(1, cue.tipColor);
  ctx.fillStyle = tipGrad;
  ctx.beginPath();
  ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
  ctx.fill();

  // --- Aim guide line ---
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

  // --- Shot prediction ---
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
      // Arrowhead
      drawArrowhead(ctx, obj.x + prediction.objectDirX * (R + 60), obj.y + prediction.objectDirY * (R + 60), Math.atan2(prediction.objectDirY, prediction.objectDirX), 'rgba(255,215,0,0.85)');
      ctx.restore();
    }
    // Ghost cue ball at contact + cue ball deflection direction (tangent)
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(contact.x, contact.y, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(102,170,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(contact.x + prediction.cueDirX * R, contact.y + prediction.cueDirY * R);
    ctx.lineTo(contact.x + prediction.cueDirX * (R + 60), contact.y + prediction.cueDirY * (R + 60));
    ctx.stroke();
    drawArrowhead(ctx, contact.x + prediction.cueDirX * (R + 60), contact.y + prediction.cueDirY * (R + 60), Math.atan2(prediction.cueDirY, prediction.cueDirX), 'rgba(102,170,255,0.85)');
    ctx.restore();
  }

  // --- Power indicator arc around cue ball ---
  if (power > 0.01) {
    ctx.save();
    // Background track
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R + 10, 0, Math.PI * 2);
    ctx.stroke();
    // Power fill
    const powerColor = power > 0.8 ? '#ff4444' : power > 0.5 ? '#ffaa22' : '#44ff88';
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(c.x, c.y, R + 10, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
    ctx.stroke();
    // Glow
    ctx.shadowColor = powerColor;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R + 10, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawArrowhead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-8, -4);
  ctx.lineTo(-8, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCuePattern(
  ctx: CanvasRenderingContext2D,
  cue: CueDesign,
  tipX: number,
  tipY: number,
  angle: number,
  cueLength: number,
): void {
  const buttStart = 0.64; // fraction along cue where butt begins
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  ctx.save();
  ctx.strokeStyle = cue.pattern === 'gold' ? '#ffd700' : shadeColor(cue.buttColor, 40);
  ctx.lineWidth = 2;

  if (cue.pattern === 'stripes') {
    for (let i = 1; i <= 3; i++) {
      const t = buttStart + (1 - buttStart) * (i / 4);
      const px = tipX - cos * cueLength * t;
      const py = tipY - sin * cueLength * t;
      ctx.beginPath();
      ctx.moveTo(px - sin * 5, py + cos * 5);
      ctx.lineTo(px + sin * 5, py - cos * 5);
      ctx.stroke();
    }
  } else if (cue.pattern === 'flame' || cue.pattern === 'gold') {
    // Zigzag flame pattern
    ctx.beginPath();
    const segs = 6;
    for (let i = 0; i <= segs; i++) {
      const t = buttStart + (1 - buttStart) * (i / segs);
      const px = tipX - cos * cueLength * t;
      const py = tipY - sin * cueLength * t;
      const off = (i % 2 === 0 ? 1 : -1) * 3.5;
      const ox = px - sin * off;
      const oy = py + cos * off;
      if (i === 0) ctx.moveTo(ox, oy);
      else ctx.lineTo(ox, oy);
    }
    ctx.stroke();
  } else if (cue.pattern === 'camo') {
    // Random blobs
    ctx.fillStyle = shadeColor(cue.buttColor, 30);
    for (let i = 0; i < 5; i++) {
      const t = buttStart + (1 - buttStart) * (i / 5) + 0.03;
      const px = tipX - cos * cueLength * t;
      const py = tipY - sin * cueLength * t;
      ctx.beginPath();
      ctx.ellipse(px, py, 3.5, 2.5, angle, 0, Math.PI * 2);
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
  const widgetR = 24;

  // Widget background — looks like a mini cue ball
  const bgGrad = ctx.createRadialGradient(wx - 6, wy - 6, 2, wx, wy, widgetR);
  bgGrad.addColorStop(0, 'rgba(60,60,60,0.95)');
  bgGrad.addColorStop(1, 'rgba(10,10,10,0.95)');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.arc(wx, wy, widgetR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crosshair grid
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(wx - widgetR + 3, wy); ctx.lineTo(wx + widgetR - 3, wy);
  ctx.moveTo(wx, wy - widgetR + 3); ctx.lineTo(wx, wy + widgetR - 3);
  ctx.stroke();
  // Diagonal guides
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  const d = widgetR * 0.7;
  ctx.moveTo(wx - d, wy - d); ctx.lineTo(wx + d, wy + d);
  ctx.moveTo(wx + d, wy - d); ctx.lineTo(wx - d, wy + d);
  ctx.stroke();

  // Center mark
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.arc(wx, wy, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Spin dot with glow
  const dx = spinX * (widgetR - 8);
  const dy = spinY * (widgetR - 8);
  const dotR = 6;
  ctx.save();
  ctx.shadowColor = '#ff4444';
  ctx.shadowBlur = 6;
  const dotGrad = ctx.createRadialGradient(wx + dx - 2, wy + dy - 2, 1, wx + dx, wy + dy, dotR);
  dotGrad.addColorStop(0, '#ff8888');
  dotGrad.addColorStop(1, '#cc2222');
  ctx.fillStyle = dotGrad;
  ctx.beginPath();
  ctx.arc(wx + dx, wy + dy, dotR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(wx + dx, wy + dy, dotR, 0, Math.PI * 2);
  ctx.stroke();

  // Labels
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '8px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TOP', wx, wy - widgetR - 4);
  ctx.fillText('DRAW', wx, wy + widgetR + 10);
}

/** Ambient scene lighting: warm overhead light + vignette. Draw last. */
export function renderLighting(ctx: CanvasRenderingContext2D): void {
  // Warm overhead pool of light
  const lightGrad = ctx.createRadialGradient(
    CANVAS_W / 2, CANVAS_H / 2, CANVAS_H * 0.2,
    CANVAS_W / 2, CANVAS_H / 2, CANVAS_W * 0.7,
  );
  lightGrad.addColorStop(0, 'rgba(255,240,200,0.04)');
  lightGrad.addColorStop(0.6, 'rgba(0,0,0,0)');
  lightGrad.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = lightGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}
