import Matter from 'matter-js';
import {
  PoolPhysicsEngine,
  createBallBody,
  BALL_RADIUS,
  TABLE_WIDTH,
  TABLE_HEIGHT,
  type CollisionEvent,
} from './physics';

/**
 * Demo: Realistic 8-ball pool collision system.
 * Click and drag to aim, release to shoot the cue ball.
 */

const app = document.getElementById('app')!;

// Create canvas
const canvas = document.createElement('canvas');
canvas.width = TABLE_WIDTH;
canvas.height = TABLE_HEIGHT;
canvas.style.cssText = `
  display: block;
  margin: 20px auto;
  background: #0a5c36;
  border: 20px solid #5c3a1e;
  border-radius: 8px;
  cursor: crosshair;
`;
app.appendChild(canvas);

const ctx = canvas.getContext('2d')!;

// Create physics engine
const physics = new PoolPhysicsEngine();

// Create balls in rack triangle formation
const balls: Matter.Body[] = [];
const rackStartX = TABLE_WIDTH * 0.7;
const rackStartY = TABLE_HEIGHT / 2;
const spacing = BALL_RADIUS * 2 + 1;

// Triangle rack: 1 + 2 + 3 + 4 + 5 = 15 balls
const rackRows = [1, 2, 3, 4, 5];
let ballIndex = 0;
for (let row = 0; row < rackRows.length; row++) {
  for (let col = 0; col < rackRows[row]; col++) {
    const x = rackStartX + row * spacing * 0.87;
    const y = rackStartY + (col - (rackRows[row] - 1) / 2) * spacing;
    const ball = createBallBody(x, y, {
      isCue: ballIndex === 0,
    });
    // Set ball colors
    ball.plugin = { color: ballIndex === 0 ? '#ffffff' : `hsl(${(ballIndex * 360) / 15}, 70%, 50%)` };
    physics.addBall(ball);
    balls.push(ball);
    ballIndex++;
  }
}

// Create cue ball separately
const cueBall = createBallBody(TABLE_WIDTH * 0.25, TABLE_HEIGHT / 2, {
  isCue: true,
});
cueBall.plugin = { color: '#ffffff' };
physics.addBall(cueBall);
balls.push(cueBall);

// Collision event logging
physics.on('ball-ball', (e: CollisionEvent) => {
  if (e.impactSpeed > 2) {
    console.log(
      `Ball-ball collision: impact=${e.impactSpeed.toFixed(2)}`,
    );
  }
});

physics.on('ball-cushion', (e: CollisionEvent) => {
  if (e.impactSpeed > 2) {
    console.log(`Ball-cushion collision: impact=${e.impactSpeed.toFixed(2)}`);
  }
});

physics.on('ball-pocket', (e: CollisionEvent) => {
  console.log('Ball pocketed!', e.ballA.label);
  physics.removeBall(e.ballA);
});

physics.on('cue-ball-pocket', () => {
  console.log('Cue ball pocketed! Respawning...');
  physics.removeBall(cueBall);
  const newCue = createBallBody(TABLE_WIDTH * 0.25, TABLE_HEIGHT / 2, {
    isCue: true,
  });
  newCue.plugin = { color: '#ffffff' };
  physics.addBall(newCue);
  balls.splice(balls.indexOf(cueBall), 1, newCue);
});

// Mouse interaction: click-drag to shoot cue ball
let isAiming = false;
let aimStart = { x: 0, y: 0 };
let aimCurrent = { x: 0, y: 0 };

canvas.addEventListener('mousedown', (e) => {
  const rect = canvas.getBoundingClientRect();
  aimStart = {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
  isAiming = true;
});

canvas.addEventListener('mousemove', (e) => {
  if (!isAiming) return;
  const rect = canvas.getBoundingClientRect();
  aimCurrent = {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
});

canvas.addEventListener('mouseup', (e) => {
  if (!isAiming) return;
  isAiming = false;
  const rect = canvas.getBoundingClientRect();
  aimCurrent = {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };

  // Shoot cue ball in opposite direction of drag (slingshot)
  const dx = aimStart.x - aimCurrent.x;
  const dy = aimStart.y - aimCurrent.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist > 10) {
    const power = Math.min(dist * 0.3, 30);
    const nx = dx / dist;
    const ny = dy / dist;
    Matter.Body.setVelocity(cueBall, { x: nx * power, y: ny * power });
    Matter.Body.setAngularVelocity(cueBall, 0);
  }
});

// Rendering
function render(): void {
  // Clear with table felt color
  ctx.fillStyle = '#0a5c36';
  ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  // Draw pockets
  ctx.fillStyle = '#000';
  for (const p of physics.table.pockets) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw aim line
  if (isAiming) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(aimStart.x, aimStart.y);
    ctx.lineTo(aimCurrent.x, aimCurrent.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Draw balls
  for (const ball of physics.getBalls()) {
    const color = (ball.plugin as { color?: string })?.color ?? '#888';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ball.position.x, ball.position.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    // Highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.arc(
      ball.position.x - BALL_RADIUS * 0.3,
      ball.position.y - BALL_RADIUS * 0.3,
      BALL_RADIUS * 0.4,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  requestAnimationFrame(render);
}

// Game loop
let lastTime = performance.now();
function gameLoop(currentTime: number): void {
  const delta = currentTime - lastTime;
  lastTime = currentTime;
  physics.update(delta);
  requestAnimationFrame(gameLoop);
}

render();
gameLoop(performance.now());

// Instructions
div: {
  const instructions = document.createElement('div');
  instructions.style.cssText = `
    text-align: center;
    font-family: sans-serif;
    color: #333;
    margin-top: 10px;
  `;
  instructions.textContent =
    'Click and drag to aim the cue ball. Release to shoot. Watch the collisions!';
  app.appendChild(instructions);
}
