import './style.css';
import Matter from 'matter-js';
import {
  createPhysicsWorld,
  createBall,
  removeBall,
  shootBall,
  allBallsStopped,
  stepPhysics,
  applyClothDrag,
  applySpeedRestitution,
  settleBalls,
  actualVelocity,
  TABLE,
  type PhysicsWorld,
} from './physics/engine';
import { rackPositions, cueBallStart } from './physics/balls';
import {
  createSpinState,
  setSpin,
  clearSpin,
  applySpinOnBallContact,
  applySpinOnRailContact,
  applyImpactSpin,
  applyThrowEffect,
  applyRollingRotation,
  type RailContact,
} from './physics/spin';
import { createInitialState, otherPlayer, type GameState } from './game/state';
import { evaluateShot } from './game/rules';
import { awardWin, awardLoss } from './game/economy';
import { findCloth, findCue } from './data/shop';
import {
  renderTable,
  renderBall,
  renderCue,
  renderSpinWidget,
  renderLighting,
  CANVAS_W,
  CANVAS_H,
  type RenderState,
} from './render/renderer';
import { PointerControls } from './ui/controls';
import { createHud } from './ui/hud';
import { createStore } from './ui/store';
import { SoundManager } from './ui/sound';
import { createControlPanel } from './ui/controlPanel';

const { Events, Body } = Matter;

const app = document.getElementById('app')!;
app.style.cssText = 'position:relative; display:flex; flex-direction:column; align-items:center; min-height:100vh; padding:20px 0 30px; box-sizing:border-box;';

// ---------- Canvas ----------
const canvas = document.createElement('canvas');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
canvas.style.cssText = 'max-width:100%; height:auto; touch-action:none; border-radius:8px;';
const ctx = canvas.getContext('2d')!;
app.appendChild(canvas);

// ---------- Game objects ----------
let world: PhysicsWorld = createPhysicsWorld();
let state: GameState = createInitialState();
const controls = new PointerControls();
const sound = new SoundManager();
const shotSpin = createSpinState();
let pendingRailContact: RailContact | null = null;

function setupBalls(): void {
  // Clear existing balls
  for (const id of [...world.ballBodies.keys()]) {
    removeBall(world, id);
  }
  // Cue ball
  const cue = cueBallStart();
  createBall(world, { id: 0, x: cue.x, y: cue.y, isCue: true });
  // Racked balls
  for (const { id, x, y } of rackPositions()) {
    createBall(world, { id, x, y });
  }
}

// ---------- Turn flow ----------
const TURN_DELAY_MS = 1000;
let turnReadyAt = 0;

/** Brief pause before the next player can take a shot. */
function beginTurn(): void {
  state.phase = 'waiting';
  turnReadyAt = performance.now() + TURN_DELAY_MS;
  panel.setShootEnabled(false);
}

function resetGame(): void {
  state = createInitialState();
  state.message = `${state.players[0].name} breaks!`;
  setupBalls();
  controls.resetSpin();
  clearSpin(shotSpin);
  panel.setPower(controls.power);
  hud.setMessage(state.message);
  hud.update(state);
  beginTurn();
}

// ---------- UI ----------
const hud = createHud(app);
hud.onNewGame(() => {
  resetGame();
});
hud.onOpenStore(() => {
  store.open(state.currentPlayer);
});
hud.onMenu(() => {
  state.phase = 'menu';
  showMenu();
});

const store = createStore(
  app,
  () => state,
  () => {
    hud.update(state);
    // Return to game over screen if game is over
    if (state.phase === 'gameover' || (state.phase === 'store' && state.winner !== null)) {
      state.phase = 'gameover';
      showGameOver();
    } else if (state.phase === 'menu') {
      showMenu();
    } else {
      state.phase = 'aiming';
      panel.setShootEnabled(true);
    }
  },
  () => {
    hud.update(state);
  },
);

const panel = createControlPanel(app, {
  onShoot: () => shoot(),
  onPower: (value) => controls.setPower(value),
  onToggleMute: () => {
    sound.setMuted(!sound.muted);
    panel.setMuted(sound.muted);
  },
});

// ---------- Menu overlay ----------
let menuEl: HTMLElement | null = null;
function showMenu(): void {
  if (menuEl) menuEl.remove();
  menuEl = document.createElement('div');
  menuEl.style.cssText = `
    position:absolute; inset:0; z-index:200;
    background: radial-gradient(ellipse at 50% 30%, rgba(30,22,14,0.97), rgba(5,4,3,0.98));
    display:flex; flex-direction:column; align-items:center; justify-content:center;
    color:#fff; font-family:system-ui,sans-serif; gap:20px; text-align:center; padding:20px;
    backdrop-filter: blur(8px);
  `;
  menuEl.innerHTML = `
    <div style="font-size:56px; filter:drop-shadow(0 4px 12px rgba(0,0,0,0.8));">🎱</div>
    <h1 style="font-size:46px; margin:0; letter-spacing:2px;
      background:linear-gradient(180deg,#ffe9a0,#ffd700 50%,#b8860b);
      -webkit-background-clip:text; background-clip:text; color:transparent;
      filter:drop-shadow(0 2px 8px rgba(255,215,0,0.25));">8ballAI</h1>
    <p style="opacity:0.75; max-width:420px; margin:0; font-size:15px; line-height:1.5;">
      Realistic 8-ball pool with physics, spin, power, a store, and turn-based multiplayer.
    </p>
    <button id="menu-play" style="
      background:linear-gradient(160deg,#2e7a42,#1e5a2e); color:#fff;
      border:1px solid rgba(90,200,120,0.4); border-radius:12px;
      padding:16px 56px; font-size:20px; font-weight:700; cursor:pointer;
      letter-spacing:2px; text-transform:uppercase;
      box-shadow:0 4px 24px rgba(46,122,66,0.45), inset 0 1px 0 rgba(255,255,255,0.15);
    ">Play</button>
    <div style="font-size:12px; opacity:0.55; max-width:400px; line-height:1.7;
      background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08);
      border-radius:10px; padding:14px 18px;">
      <div style="color:#b8963e; font-weight:600; margin-bottom:6px; letter-spacing:1px;">CONTROLS</div>
      Drag on the table to aim · Mouse wheel or slider for power<br/>
      Press <b>Shoot</b> (or Space) to strike · Drag the red-dot widget for spin<br/>
      Mouse and touch supported
    </div>
  `;
  app.appendChild(menuEl);
  const playBtn = menuEl.querySelector('#menu-play') as HTMLButtonElement;
  playBtn.onmouseenter = () => {
    playBtn.style.background = 'linear-gradient(160deg,#3a9a52,#2e7a42)';
    playBtn.style.boxShadow = '0 4px 32px rgba(46,122,66,0.65), inset 0 1px 0 rgba(255,255,255,0.2)';
  };
  playBtn.onmouseleave = () => {
    playBtn.style.background = 'linear-gradient(160deg,#2e7a42,#1e5a2e)';
    playBtn.style.boxShadow = '0 4px 24px rgba(46,122,66,0.45), inset 0 1px 0 rgba(255,255,255,0.15)';
  };
  playBtn.addEventListener('click', () => {
    menuEl!.remove();
    menuEl = null;
    resetGame();
  });
}

// ---------- Shot tracking ----------
let shotActive = false;
let shotPocketed: number[] = [];
let cuePocketedThisShot = false;
let firstContactId: number | null = null;
const pocketedThisShotSet = new Set<number>();
let lastHitSound = 0;

// Collision sounds + cushion contact capture for spin
Events.on(world.engine, 'collisionStart', (event) => {
  if (state.phase !== 'shooting') return;

  // Record cue-ball cushion contacts so side spin can kick off the rail
  const cueBody = world.ballBodies.get(0);
  if (cueBody) {
    for (const pair of event.pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;
      const other = a === cueBody ? b : b === cueBody ? a : null;
      if (other && other.label === 'rail') {
        let nx = pair.collision.normal.x;
        let ny = pair.collision.normal.y;
        // Ensure the normal points from the cushion toward the cue ball
        if (nx * (cueBody.position.x - other.position.x) + ny * (cueBody.position.y - other.position.y) < 0) {
          nx = -nx;
          ny = -ny;
        }
        pendingRailContact = {
          normal: { x: nx, y: ny },
          speed: Math.hypot(cueBody.velocity.x, cueBody.velocity.y),
        };
      }
    }
  }

  const now = performance.now();
  if (now - lastHitSound < 40) return;
  for (const pair of event.pairs) {
    const a = pair.bodyA;
    const b = pair.bodyB;
    if (a.label === 'pocket' || b.label === 'pocket') continue;
    const speed = Math.max(a.speed, b.speed);
    if (speed < 0.5) continue;
    const intensity = Math.min(1, speed / 15);
    if (a.label.startsWith('ball') && b.label.startsWith('ball')) {
      sound.playBallHit(intensity);
    } else {
      sound.playRailHit(intensity);
    }
    lastHitSound = now;
    break;
  }
});

// Pocket detection via distance check (simpler and more reliable than sensors for fast balls).
// Balls that end up beyond the rails (e.g. squeezed past a pocket sensor)
// count as pocketed too, so they can never get stuck backstage.
function checkPockets(): void {
  const pockets = [
    { x: 0, y: 0 }, { x: TABLE.width, y: 0 }, { x: 0, y: TABLE.height }, { x: TABLE.width, y: TABLE.height },
    { x: TABLE.width / 2, y: 0 }, { x: TABLE.width / 2, y: TABLE.height },
  ];
  for (const [id, body] of world.ballBodies.entries()) {
    const pos = body.position;
    const outOfBounds =
      pos.x < -TABLE.rail || pos.x > TABLE.width + TABLE.rail ||
      pos.y < -TABLE.rail || pos.y > TABLE.height + TABLE.rail;
    let pocketed = outOfBounds;
    if (!pocketed) {
      for (const pk of pockets) {
        if (Math.hypot(pos.x - pk.x, pos.y - pk.y) < TABLE.pocketRadius * 0.8) {
          pocketed = true;
          break;
        }
      }
    }
    if (pocketed) {
      if (id === 0) {
        cuePocketedThisShot = true;
      } else if (!pocketedThisShotSet.has(id)) {
        pocketedThisShotSet.add(id);
        shotPocketed.push(id);
      }
      removeBall(world, id);
      sound.playPocket();
    }
  }
}

// First-contact detection
function detectFirstContact(): void {
  const cue = world.ballBodies.get(0);
  if (!cue) return;
  const cuePos = cue.position;
  for (const [id, body] of world.ballBodies.entries()) {
    if (id === 0) continue;
    const d = Math.hypot(body.position.x - cuePos.x, body.position.y - cuePos.y);
    if (d < TABLE.ballRadius * 2 + 2) {
      if (firstContactId === null) {
        firstContactId = id;
      }
    }
  }
}

// ---------- Shooting ----------
function shoot(): void {
  if (state.phase !== 'aiming') return;
  if (controls.power < 0.02) return;

  const maxSpeed = 18; // top shot speed — full-power break speed
  const speed = controls.power * maxSpeed;
  const vx = Math.cos(controls.angle) * speed;
  const vy = Math.sin(controls.angle) * speed;

  setSpin(shotSpin, controls.spinX, controls.spinY);
  shootBall(world, 0, vx, vy);
  // Side spin makes the cue ball visibly rotate when struck
  const cueBody = world.ballBodies.get(0);
  if (cueBody && controls.spinX !== 0) {
    Body.setAngularVelocity(cueBody, controls.spinX * 0.5);
  }
  sound.playShoot(controls.power);

  state.phase = 'shooting';
  shotActive = true;
  shotPocketed = [];
  cuePocketedThisShot = false;
  firstContactId = null;
  pocketedThisShotSet.clear();
  panel.setShootEnabled(false);
  hud.setMessage('');
}

// ---------- Shot resolution ----------
function resolveShot(): void {
  shotActive = false;
  settleBalls(world);
  clearSpin(shotSpin);
  pendingRailContact = null;
  const outcome = evaluateShot(state, shotPocketed, cuePocketedThisShot, firstContactId);

  // Handle cue ball pocketed -> respot or ball in hand (simplified: respot at start)
  if (cuePocketedThisShot) {
    const cue = cueBallStart();
    createBall(world, { id: 0, x: cue.x, y: cue.y, isCue: true });
  }

  switch (outcome.type) {
    case 'win': {
      state.phase = 'gameover';
      state.winner = outcome.winner;
      const winner = state.players[outcome.winner];
      const reward = awardWin(winner, state.winStreak);
      state.message = `${winner.name} wins! +${reward} coins`;
      sound.playWin();
      break;
    }
    case 'lose': {
      state.phase = 'gameover';
      state.winner = outcome.winner;
      const winner = state.players[outcome.winner];
      const loser = state.players[otherPlayer(outcome.winner)];
      const reward = awardWin(winner, 0);
      awardLoss(loser);
      state.message = `${winner.name} wins! ${loser.name} pocketed the 8 ball early. +${reward} coins`;
      sound.playLose();
      break;
    }
    case 'foul': {
      state.currentPlayer = otherPlayer(state.currentPlayer);
      state.message = `${outcome.reason}. Ball in hand for ${state.players[state.currentPlayer].name}.`;
      beginTurn();
      break;
    }
    case 'continue': {
      state.message = `${state.players[state.currentPlayer].name} pockets a ball — shoot again!`;
      beginTurn();
      break;
    }
    case 'switch': {
      state.currentPlayer = otherPlayer(state.currentPlayer);
      state.message = `${state.players[state.currentPlayer].name}'s turn.`;
      beginTurn();
      break;
    }
  }

  state.shotNumber += 1;
  state.pocketedThisShot = [];
  panel.setShootEnabled(state.phase === 'aiming');
  hud.setMessage(state.message);
  hud.update(state);

  if (state.phase === 'gameover') {
    setTimeout(() => showGameOver(), 1500);
  }
}

function showGameOver(): void {
  if (menuEl) menuEl.remove();
  menuEl = document.createElement('div');
  menuEl.style.cssText = `
    position:absolute; inset:0; z-index:200;
    background: radial-gradient(ellipse at 50% 30%, rgba(30,22,14,0.97), rgba(5,4,3,0.98));
    display:flex; flex-direction:column; align-items:center; justify-content:center;
    color:#fff; font-family:system-ui,sans-serif; gap:20px;
    backdrop-filter: blur(8px);
  `;
  const winner = state.players[state.winner ?? 0];
  menuEl.innerHTML = `
    <div style="font-size:64px; filter:drop-shadow(0 4px 16px rgba(255,215,0,0.4));">🏆</div>
    <h1 style="font-size:40px; margin:0; letter-spacing:1px;
      background:linear-gradient(180deg,#ffe9a0,#ffd700 50%,#b8860b);
      -webkit-background-clip:text; background-clip:text; color:transparent;
      filter:drop-shadow(0 2px 8px rgba(255,215,0,0.25));">${winner.name} Wins!</h1>
    <div style="font-size:16px; opacity:0.85; background:rgba(255,255,255,0.05);
      border:1px solid rgba(184,150,62,0.25); border-radius:12px; padding:14px 24px;">
      Wallet: <span style="color:#ffd700; font-weight:700;">${state.players[0].name} ${state.players[0].wallet}c</span>
      · <span style="color:#ffd700; font-weight:700;">${state.players[1].name} ${state.players[1].wallet}c</span>
    </div>
    <div style="display:flex; gap:14px;">
      <button id="go-again" style="
        background:linear-gradient(160deg,#2e7a42,#1e5a2e);color:#fff;
        border:1px solid rgba(90,200,120,0.4);border-radius:10px;
        padding:14px 36px;font-size:16px;font-weight:700;cursor:pointer;
        box-shadow:0 2px 12px rgba(46,122,66,0.4);
      ">Play Again</button>
      <button id="to-store" style="
        background:linear-gradient(160deg,#8a6a1a,#6a4e0e);color:#fff;
        border:1px solid rgba(255,215,0,0.3);border-radius:10px;
        padding:14px 36px;font-size:16px;font-weight:700;cursor:pointer;
        box-shadow:0 2px 12px rgba(138,106,26,0.4);
      ">Visit Store</button>
    </div>
  `;
  app.appendChild(menuEl);
  menuEl.querySelector('#go-again')!.addEventListener('click', () => {
    menuEl!.remove(); menuEl = null; resetGame();
  });
  menuEl.querySelector('#to-store')!.addEventListener('click', () => {
    menuEl!.remove(); menuEl = null;
    state.phase = 'store';
    store.open(state.currentPlayer);
  });
}

// ---------- Pointer events ----------
function pointerPos(e: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
}

canvas.addEventListener('pointerdown', (e) => {
  if (state.phase !== 'aiming' || shotActive) return;
  sound.ensureContext();
  const cue = world.ballBodies.get(0);
  if (!cue) return;
  const { x, y } = pointerPos(e);
  if (controls.onPointerDown(x, y, cue.position, e.pointerId)) {
    canvas.setPointerCapture(e.pointerId);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (state.phase !== 'aiming' || shotActive) return;
  const cue = world.ballBodies.get(0);
  if (!cue) return;
  const { x, y } = pointerPos(e);
  controls.onPointerMove(x, y, cue.position);
});

canvas.addEventListener('pointerup', () => {
  if (state.phase !== 'aiming' || shotActive) return;
  controls.onPointerUp();
});

canvas.addEventListener('pointercancel', () => {
  controls.onPointerUp();
});

// Mouse wheel adjusts power independently of aim
canvas.addEventListener(
  'wheel',
  (e) => {
    if (state.phase !== 'aiming' || shotActive) return;
    e.preventDefault();
    controls.onWheel(e.deltaY);
    panel.setPower(controls.power);
  },
  { passive: false },
);

// Space bar shoots
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    sound.ensureContext();
    shoot();
  }
});

// ---------- Render loop ----------
function currentRenderState(): RenderState {
  const cue = world.ballBodies.get(0);
  const cuePos = cue ? { x: cue.position.x, y: cue.position.y } : cueBallStart();
  const ballPositions = new Map<number, { x: number; y: number; angle: number }>();
  for (const [id, body] of world.ballBodies.entries()) {
    ballPositions.set(id, { x: body.position.x, y: body.position.y, angle: body.angle });
  }
  const player = state.players[state.currentPlayer];
  return {
    cloth: findCloth(player.activeCloth),
    cue: findCue(player.activeCue),
    cueBallPos: cuePos,
    aimAngle: controls.angle,
    power: controls.power,
    spinX: controls.spinX,
    spinY: controls.spinY,
    showCue: state.phase === 'aiming' && !shotActive && !!cue,
    ballInHand: cuePocketedThisShot,
    ballPositions,
    pocketedIds: new Set(state.pocketedEver),
  };
}

function render(): void {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  const rs = currentRenderState();
  renderTable(ctx, rs.cloth);
  // Draw balls (skip cue ball, drawn with cue)
  for (const [id, pos] of rs.ballPositions.entries()) {
    if (id === 0) continue;
    renderBall(ctx, id, pos.x, pos.y, pos.angle);
  }
  // Cue ball
  const cuePos = rs.ballPositions.get(0);
  if (cuePos) {
    renderBall(ctx, 0, rs.cueBallPos.x, rs.cueBallPos.y, cuePos.angle);
  }
  renderCue(ctx, rs);
  renderSpinWidget(ctx, rs.cueBallPos, rs.spinX, rs.spinY, state.phase === 'aiming' && !shotActive);
  renderLighting(ctx);
}

function loop(_now: number): void {
  if (state.phase === 'waiting' && _now >= turnReadyAt) {
    state.phase = 'aiming';
    panel.setShootEnabled(true);
  }
  if (state.phase === 'shooting' || shotActive) {
    // Capture pre-step velocities for spin effects (actual velocity from
    // the position delta, which includes the previous step's impulses)
    const preVelocities = new Map<number, { x: number; y: number }>();
    for (const [id, body] of world.ballBodies.entries()) {
      preVelocities.set(id, actualVelocity(body));
    }
    // Speed-dependent restitution before the step: slow collisions are
    // inelastic, fast ones lively (real pool ball behavior).
    applySpeedRestitution(world);
    // Fixed timestep physics
    stepPhysics(world);
    applyClothDrag(world);
    // Spin effects, applied after the step using pre-impact velocity
    if (pendingRailContact) {
      const cue = world.ballBodies.get(0);
      if (cue) applySpinOnRailContact(cue, pendingRailContact, shotSpin);
      pendingRailContact = null;
    }
    applySpinOnBallContact(world, shotSpin, preVelocities.get(0) ?? null);
    applyThrowEffect(world, preVelocities);
    applyImpactSpin(world, preVelocities);
    applyRollingRotation(world);
    detectFirstContact();
    checkPockets();
    if (allBallsStopped(world)) {
      resolveShot();
    }
  }

  render();
  requestAnimationFrame(loop);
}

// ---------- Boot ----------
setupBalls();
state.phase = 'menu';
panel.setShootEnabled(false);
hud.update(state);
hud.setMessage('Press Play to start');
showMenu();
requestAnimationFrame(loop);
