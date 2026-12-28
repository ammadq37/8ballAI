import Matter from 'matter-js';
import {
  GRAVITY_SCALE,
  POSITION_ITERATIONS,
  VELOCITY_ITERATIONS,
  CONSTRAINT_ITERATIONS,
  TABLE_WIDTH,
  TABLE_HEIGHT,
  CUSHION_WIDTH,
  POCKET_RADIUS,
} from './constants';
import { createCushionBody } from './materials';

/**
 * Collision event types emitted by the physics engine.
 */
export type CollisionEventType =
  | 'ball-ball'
  | 'ball-cushion'
  | 'ball-pocket'
  | 'cue-ball-pocket';

export interface CollisionEvent {
  type: CollisionEventType;
  ballA: Matter.Body;
  ballB?: Matter.Body;
  position: { x: number; y: number };
  impactSpeed: number;
}

type CollisionListener = (event: CollisionEvent) => void;

/**
 * Pool table boundaries as Matter.js bodies.
 */
export interface TableBodies {
  cushions: Matter.Body[];
  pockets: { x: number; y: number }[];
}

/**
 * Creates the pool table boundaries including cushions and pocket positions.
 */
export function createTableBodies(): TableBodies {
  const cushions: Matter.Body[] = [];
  const halfW = TABLE_WIDTH / 2;
  const halfH = TABLE_HEIGHT / 2;
  const cw = CUSHION_WIDTH;

  // Top cushion
  cushions.push(createCushionBody(halfW, -cw / 2, TABLE_WIDTH + cw * 2, cw));
  // Bottom cushion
  cushions.push(
    createCushionBody(halfW, TABLE_HEIGHT + cw / 2, TABLE_WIDTH + cw * 2, cw),
  );
  // Left cushion
  cushions.push(createCushionBody(-cw / 2, halfH, cw, TABLE_HEIGHT));
  // Right cushion
  cushions.push(
    createCushionBody(TABLE_WIDTH + cw / 2, halfH, cw, TABLE_HEIGHT),
  );

  // Pocket positions (6 pockets: 4 corners + 2 side)
  const pockets = [
    { x: 0, y: 0 },
    { x: TABLE_WIDTH, y: 0 },
    { x: 0, y: TABLE_HEIGHT },
    { x: TABLE_WIDTH, y: TABLE_HEIGHT },
    { x: TABLE_WIDTH / 2, y: 0 },
    { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT },
  ];

  return { cushions, pockets };
}

/**
 * Checks if a position is within a pocket.
 */
export function isInPocket(
  x: number,
  y: number,
  pockets: { x: number; y: number }[],
  radius: number = POCKET_RADIUS,
): boolean {
  return pockets.some((p) => {
    const dx = x - p.x;
    const dy = y - p.y;
    return dx * dx + dy * dy < radius * radius;
  });
}

/**
 * calculates the effective restitution for a collision between two bodies.
 * Matter.js uses the maximum of the two bodies' restitution values by default,
 * but for pool we want material-pair specific values.
 */
export function getPairRestitution(bodyA: Matter.Body, bodyB: Matter.Body): number {
  const aIsBall = bodyA.label.includes('ball');
  const bIsBall = bodyB.label.includes('ball');
  const aIsCushion = bodyA.label === 'cushion';
  const bIsCushion = bodyB.label === 'cushion';

  if (aIsBall && bIsBall) return 0.95;
  if ((aIsBall && bIsCushion) || (aIsCushion && bIsBall)) return 0.75;

  // Default: use Matter.js behavior (max of both)
  return Math.max(bodyA.restitution, bodyB.restitution);
}

/**
 * Applies a custom impulse-based collision response between two balls.
 * This gives more control over collision realism than Matter.js defaults.
 *
 * Physics: conservation of momentum + coefficient of restitution.
 *
 * For two balls with masses m1, m2 and velocities v1, v2 colliding along
 * the normal direction n:
 *
 *   v1' = v1 - (1+e) * (m2/(m1+m2)) * ((v1-v2)·n) * n
 *   v2' = v2 + (1+e) * (m1/(m1+m2)) * ((v1-v2)·n) * n
 *
 * where e is the coefficient of restitution.
 */
export function resolveBallBallCollision(
  ballA: Matter.Body,
  ballB: Matter.Body,
  restitution: number = 0.95,
): void {
  const m1 = ballA.mass;
  const m2 = ballB.mass;

  // Normal direction (from A to B)
  const dx = ballB.position.x - ballA.position.x;
  const dy = ballB.position.y - ballA.position.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;

  // Relative velocity
  const rvx = ballB.velocity.x - ballA.velocity.x;
  const rvy = ballB.velocity.y - ballA.velocity.y;

  // Relative velocity along normal
  const velAlongNormal = rvx * nx + rvy * ny;

  // Don't resolve if balls are separating
  if (velAlongNormal > 0) return;

  // Impulse scalar
  const j = (-(1 + restitution) * velAlongNormal) / (1 / m1 + 1 / m2);

  // Apply impulse
  const ix = j * nx;
  const iy = j * ny;

  Matter.Body.setVelocity(ballA, {
    x: ballA.velocity.x - (ix / m1),
    y: ballA.velocity.y - (iy / m1),
  });
  Matter.Body.setVelocity(ballB, {
    x: ballB.velocity.x + (ix / m2),
    y: ballB.velocity.y + (iy / m2),
  });
}

/**
 * Pool physics engine wrapping Matter.js with pool-specific configuration.
 */
export class PoolPhysicsEngine {
  readonly engine: Matter.Engine;
  readonly world: Matter.World;
  readonly table: TableBodies;

  private listeners: Map<CollisionEventType, Set<CollisionListener>> = new Map();
  private ballBodies: Set<Matter.Body> = new Set();

  constructor() {
    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: 0, scale: GRAVITY_SCALE },
      positionIterations: POSITION_ITERATIONS,
      velocityIterations: VELOCITY_ITERATIONS,
      constraintIterations: CONSTRAINT_ITERATIONS,
      enableSleeping: true,
    });

    this.world = this.engine.world;
    this.table = createTableBodies();

    // Add table cushions to the world
    Matter.World.add(this.world, this.table.cushions);

    this.setupCollisionTracking();
  }

  /**
   * Registers a ball body with the physics engine.
   */
  addBall(body: Matter.Body): void {
    this.ballBodies.add(body);
    Matter.World.add(this.world, body);
  }

  /**
   * Removes a ball body from the physics engine.
   */
  removeBall(body: Matter.Body): void {
    this.ballBodies.delete(body);
    Matter.World.remove(this.world, body);
  }

  /**
   * Gets all registered ball bodies.
   */
  getBalls(): Matter.Body[] {
    return Array.from(this.ballBodies);
  }

  /**
   * Steps the physics simulation forward by one tick.
   */
  update(deltaTime: number = 1000 / 60): void {
    Matter.Engine.update(this.engine, deltaTime);
    this.checkPockets();
  }

  /**
   * Subscribes to collision events.
   */
  on(type: CollisionEventType, listener: CollisionListener): void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(listener);
  }

  /**
   * Unsubscribes from collision events.
   */
  off(type: CollisionEventType, listener: CollisionListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  /**
   * Emits a collision event to all subscribed listeners.
   */
  private emit(event: CollisionEvent): void {
    this.listeners.get(event.type)?.forEach((l) => l(event));
  }

  /**
   * Sets up Matter.js collision event tracking.
   */
  private setupCollisionTracking(): void {
    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair;
        const aIsBall = this.ballBodies.has(bodyA);
        const bIsBall = this.ballBodies.has(bodyB);

        if (aIsBall && bIsBall) {
          const impactSpeed = Matter.Vector.magnitude(
            Matter.Vector.sub(bodyA.velocity, bodyB.velocity),
          );
          this.emit({
            type: 'ball-ball',
            ballA: bodyA,
            ballB: bodyB,
            position: {
              x: (bodyA.position.x + bodyB.position.x) / 2,
              y: (bodyA.position.y + bodyB.position.y) / 2,
            },
            impactSpeed,
          });
        } else if (aIsBall || bIsBall) {
          const ball = aIsBall ? bodyA : bodyB;
          const impactSpeed = Matter.Vector.magnitude(ball.velocity);
          this.emit({
            type: 'ball-cushion',
            ballA: ball,
            position: { ...ball.position },
            impactSpeed,
          });
        }
      }
    });
  }

  /**
   * Checks if any balls have fallen into pockets.
   */
  private checkPockets(): void {
    for (const ball of this.ballBodies) {
      if (isInPocket(ball.position.x, ball.position.y, this.table.pockets)) {
        const isCue = ball.label === 'cue-ball';
        this.emit({
          type: isCue ? 'cue-ball-pocket' : 'ball-pocket',
          ballA: ball,
          position: { ...ball.position },
          impactSpeed: Matter.Vector.magnitude(ball.velocity),
        });
      }
    }
  }

  /**
   * Cleans up the physics engine.
   */
  destroy(): void {
    Matter.Engine.clear(this.engine);
    Matter.World.clear(this.world, false);
    this.listeners.clear();
    this.ballBodies.clear();
  }
}
