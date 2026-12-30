import Matter from 'matter-js';

const { Engine, World, Bodies, Body, Sleeping, Resolver } = Matter;

// Table playing surface dimensions (2:1 ratio, regulation style)
export const TABLE = {
  width: 1000,
  height: 500,
  rail: 60, // rail width outside playing surface
  pocketRadius: 26,
  ballRadius: 12.5,
};

// Realistic pool ball physics constants
export const PHYSICS = {
  // Cushion sliding friction: low values let balls roll long distances
  friction: 0.003,
  // Matter.js combines contact friction as min(friction) * max(frictionStatic)
  // and can cancel tangential velocity under the static limit — high static
  // friction makes touching balls/cushions glue together. Keep it near zero
  // everywhere so balls slide off each other while still resting in contact.
  frictionStatic: 0.05,
  // Ball contacts are nearly frictionless (polished resin)
  ballFriction: 0.001,
  // Ball-ball restitution: firm but not lively — balls transfer momentum
  // instead of ping-ponging (real pool feel). Real pool balls ~0.92-0.98
  // at high speed, dropping at low speed.
  restitution: 0.92,
  // Cushions absorb more than balls: controlled rebound, not bouncy.
  // Real cushion restitution ~0.7-0.85 depending on speed and cloth.
  railRestitution: 0.78,
  density: 0.001,
  // Exponential air drag, applied during integration (Body.update) so it
  // scales collision impulses instead of erasing them.
  frictionAir: 0.0025,
  // Constant cloth deceleration (applyClothDrag) brings balls smoothly to
  // an exact full stop; low values let balls roll long distances.
  // Real rolling resistance on pool cloth ~0.01-0.02 g deceleration.
  clothDecel: 0.012,
  // Additional velocity-proportional drag: faster balls experience slightly
  // more resistance (models the transition from rolling to sliding at high
  // speed, where the ball skids before settling into a roll).
  clothDragLinear: 0.004,
  // Spin decay per step: side spin and follow/draw bleed off as the ball
  // rolls. Real spin persists for several seconds on a rolling ball.
  spinDecay: 0.995,
  // Throw effect: tiny tangential velocity transfer between colliding balls
  // due to contact friction. Real throw is small but noticeable on cut shots.
  throwEffect: 0.02,
  // Cushion "grab": side spin (english) changes rebound angle. Higher values
  // give more pronounced kick off the rail.
  cushionSpinGrab: 0.35,
  // Speed below which restitution drops off (slow collisions are inelastic)
  lowSpeedRestitutionThreshold: 1.5,
  lowSpeedRestitutionMin: 0.55,
};

export interface PhysicsWorld {
  engine: Matter.Engine;
  tableBodies: Matter.Body[];
  ballBodies: Map<number, Matter.Body>;
  pocketZones: Matter.Body[];
}

export function createPhysicsWorld(): PhysicsWorld {
  const engine = Engine.create({
    enableSleeping: true,
    positionIterations: 12,
    velocityIterations: 8,
    constraintIterations: 4,
  });

  // Global friction air for realistic rolling deceleration
  engine.gravity.scale = 0; // top-down view, no gravity

  // Matter.js treats contacts slower than _restingThresh as "resting"
  // contacts, which absorbs all velocity instead of bouncing — balls
  // hitting cushions slowly stopped dead. Lower it so cushion hits
  // rebound with restitution at any speed (verified by simulation).
  (Resolver as unknown as { _restingThresh: number })._restingThresh = 0.1;

  const tableBodies: Matter.Body[] = [];
  const ballBodies = new Map<number, Matter.Body>();
  const pocketZones: Matter.Body[] = [];

  const { width: W, height: H, rail: R, pocketRadius: PR } = TABLE;
  const t = 40; // wall thickness

  const railOpts = {
    isStatic: true,
    restitution: PHYSICS.railRestitution,
    friction: PHYSICS.friction,
    frictionStatic: PHYSICS.frictionStatic,
    label: 'rail',
  };

  // Build rails as segments between pockets so balls can fall in.
  // Corner pocket centers
  const corners = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: 0, y: H },
    { x: W, y: H },
  ];
  // Side pocket centers (middle of top and bottom rails)
  const sides = [
    { x: W / 2, y: 0 },
    { x: W / 2, y: H },
  ];

  const allPockets = [...corners, ...sides];

  // Helper to create a rail segment from point A to point B
  function railSegment(x1: number, y1: number, x2: number, y2: number) {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const length = Math.hypot(x2 - x1, y2 - y1);
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const body = Bodies.rectangle(cx, cy, length, t, {
      ...railOpts,
      angle,
    });
    tableBodies.push(body);
    return body;
  }

  // Top rail: from top-left corner pocket to top-middle pocket, then to top-right corner pocket
  const topY = -t / 2;
  railSegment(corners[0].x + PR, topY, sides[0].x - PR, topY);
  railSegment(sides[0].x + PR, topY, corners[1].x - PR, topY);

  // Bottom rail
  const botY = H + t / 2;
  railSegment(corners[2].x + PR, botY, sides[1].x - PR, botY);
  railSegment(sides[1].x + PR, botY, corners[3].x - PR, botY);

  // Left rail: between the two left corner pockets
  const leftX = -t / 2;
  railSegment(leftX, corners[0].y + PR, leftX, corners[2].y - PR);

  // Right rail
  const rightX = W + t / 2;
  railSegment(rightX, corners[1].y + PR, rightX, corners[3].y - PR);

  // Pocket sensor zones (slightly larger than visual pocket)
  for (const p of allPockets) {
    const zone = Bodies.circle(p.x, p.y, PR * 0.9, {
      isStatic: true,
      isSensor: true,
      label: 'pocket',
    });
    pocketZones.push(zone);
  }

  // Invisible boundary walls behind pockets to catch balls that miss the sensor
  // (keeps balls from escaping the table entirely)
  const catchOpts = { ...railOpts, isStatic: true };
  tableBodies.push(Bodies.rectangle(W / 2, -R - t, W + R * 2 + t * 2, t, catchOpts)); // top catch
  tableBodies.push(Bodies.rectangle(W / 2, H + R + t, W + R * 2 + t * 2, t, catchOpts)); // bottom catch
  tableBodies.push(Bodies.rectangle(-R - t, H / 2, t, H + R * 2 + t * 2, catchOpts)); // left catch
  tableBodies.push(Bodies.rectangle(W + R + t, H / 2, t, H + R * 2 + t * 2, catchOpts)); // right catch

  World.add(engine.world, [...tableBodies, ...pocketZones]);

  return { engine, tableBodies, ballBodies, pocketZones };
}

export interface BallOptions {
  id: number;
  x: number;
  y: number;
  isCue?: boolean;
}

export function createBall(world: PhysicsWorld, opts: BallOptions): Matter.Body {
  const body = Bodies.circle(opts.x, opts.y, TABLE.ballRadius, {
    restitution: PHYSICS.restitution,
    friction: PHYSICS.ballFriction,
    frictionStatic: PHYSICS.frictionStatic,
    // No sleeping: Matter.js sleeping instantly zeroes velocity, which made
    // rolling balls freeze abruptly. Drag brings balls smoothly to a stop.
    frictionAir: PHYSICS.frictionAir,
    density: PHYSICS.density,
    sleepThreshold: 0,
    label: opts.isCue ? `ball-cue` : `ball-${opts.id}`,
    plugin: { ballId: opts.id, isCue: !!opts.isCue },
  });
  world.ballBodies.set(opts.id, body);
  World.add(world.engine.world, body);
  return body;
}

export function removeBall(world: PhysicsWorld, id: number): void {
  const body = world.ballBodies.get(id);
  if (body) {
    World.remove(world.engine.world, body);
    world.ballBodies.delete(id);
  }
}

export function resetBall(world: PhysicsWorld, id: number, x: number, y: number): void {
  const body = world.ballBodies.get(id);
  if (body) {
    Body.setPosition(body, { x, y });
    Body.setVelocity(body, { x: 0, y: 0 });
    Body.setAngularVelocity(body, 0);
    Body.setStatic(body, false);
    Sleeping.set(body, false);
  }
}

export function shootBall(world: PhysicsWorld, id: number, vx: number, vy: number): void {
  const body = world.ballBodies.get(id);
  if (!body) return;
  Body.setStatic(body, false);
  Sleeping.set(body, false);
  Body.setVelocity(body, { x: vx, y: vy });
  body.isSleeping = false;
}

export function allBallsStopped(world: PhysicsWorld): boolean {
  for (const body of world.ballBodies.values()) {
    if (body.isSleeping) continue;
    const v = body.velocity;
    if (Math.hypot(v.x, v.y) > 0.05) return false;
  }
  return true;
}

export function stepPhysics(world: PhysicsWorld): void {
  Engine.update(world.engine, 1000 / 60);
}

/**
 * Actual velocity from the Verlet position delta. body.velocity is stale
 * once the collision solver has run (it predates the solver's impulses),
 * so all post-step logic must read position - positionPrev instead —
 * otherwise writing velocity back erases collision momentum.
 */
export function actualVelocity(body: Matter.Body): { x: number; y: number } {
  const b = body as Matter.Body & { positionPrev: { x: number; y: number } };
  return { x: b.position.x - b.positionPrev.x, y: b.position.y - b.positionPrev.y };
}

/** Actual angular velocity from the angle delta (same staleness caveat). */
export function actualAngularVelocity(body: Matter.Body): number {
  const b = body as Matter.Body & { anglePrev: number };
  return b.angle - b.anglePrev;
}

/**
 * Cloth resistance model. Two components:
 * 1. Constant deceleration (rolling resistance) — brings balls smoothly to
 *    an exact full stop regardless of speed.
 * 2. Velocity-proportional drag — faster balls skid slightly (sliding
 *    friction exceeds rolling resistance at high speed), so hard shots
 *    lose a bit more energy early then settle into a smooth roll.
 */
export function applyClothDrag(world: PhysicsWorld): void {
  const decel = PHYSICS.clothDecel;
  const linear = PHYSICS.clothDragLinear;
  for (const body of world.ballBodies.values()) {
    const { x: vx, y: vy } = actualVelocity(body);
    const speed = Math.hypot(vx, vy);
    if (speed === 0) continue;
    // Total speed loss this step: constant + proportional
    const loss = decel + speed * linear;
    if (speed <= loss) {
      Body.setVelocity(body, { x: 0, y: 0 });
      Body.setAngularVelocity(body, 0);
      continue;
    }
    const scale = (speed - loss) / speed;
    Body.setVelocity(body, { x: vx * scale, y: vy * scale });
    // Angular velocity decays with the ball's speed (rolling without
    // slipping ties spin to velocity) plus a small extra spin decay so
    // side spin bleeds off even while the ball keeps rolling.
    const spinScale = scale * PHYSICS.spinDecay;
    Body.setAngularVelocity(body, actualAngularVelocity(body) * spinScale);
  }
}

/**
 * Speed-dependent restitution: slow collisions are more inelastic (energy
 * lost to cloth contact time and sound), fast collisions are lively.
 * Applied by temporarily adjusting body restitution before the step.
 */
export function applySpeedRestitution(world: PhysicsWorld): void {
  const threshold = PHYSICS.lowSpeedRestitutionThreshold;
  const minR = PHYSICS.lowSpeedRestitutionMin;
  const maxR = PHYSICS.restitution;
  for (const body of world.ballBodies.values()) {
    const v = actualVelocity(body);
    const speed = Math.hypot(v.x, v.y);
    if (speed >= threshold) {
      body.restitution = maxR;
    } else {
      // Linear falloff from maxR at threshold to minR at rest
      const t = Math.max(0, speed / threshold);
      body.restitution = minR + (maxR - minR) * t;
    }
  }
}

/** Zero out residual motion of settled balls when a shot resolves. */
export function settleBalls(world: PhysicsWorld): void {
  for (const body of world.ballBodies.values()) {
    const { x, y } = actualVelocity(body);
    if (Math.hypot(x, y) < 0.5) {
      Body.setVelocity(body, { x: 0, y: 0 });
      Body.setAngularVelocity(body, 0);
    }
  }
}

export function getBallPosition(world: PhysicsWorld, id: number): { x: number; y: number } | null {
  const body = world.ballBodies.get(id);
  if (!body) return null;
  return { x: body.position.x, y: body.position.y };
}
