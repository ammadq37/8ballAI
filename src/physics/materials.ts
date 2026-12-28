import Matter from 'matter-js';
import {
  BALL_MASS,
  CUE_BALL_MASS,
  BALL_RADIUS,
  BALL_BALL_RESTITUTION,
  BALL_CUSHION_RESTITUTION,
  BALL_BALL_FRICTION,
  BALL_CUSHION_FRICTION,
} from './constants';

/**
 * Material properties for pool balls and cushions.
 * Extends Matter.js body properties with pool-specific physics.
 */
export interface PoolBodyOptions {
  /** Mass in grams. Different balls can have different weights. */
  mass: number;
  /** Coefficient of restitution (bounciness) for this material. */
  restitution: number;
  /** Surface friction coefficient. */
  friction: number;
  /** Friction static (resistance to start sliding). */
  frictionStatic: number;
  /** Density for physics calculations. */
  density: number;
}

/**
 * Predefined material presets for pool tables.
 */
export const Materials = {
  /** Standard phenolic resin pool ball. */
  poolBall(): PoolBodyOptions {
    return {
      mass: BALL_MASS,
      restitution: BALL_BALL_RESTITUTION,
      friction: BALL_BALL_FRICTION,
      frictionStatic: 0.5,
      density: 0.001,
    };
  },

  /** Cue ball — often slightly different density. */
  cueBall(): PoolBodyOptions {
    return {
      mass: CUE_BALL_MASS,
      restitution: BALL_BALL_RESTITUTION,
      friction: BALL_BALL_FRICTION,
      frictionStatic: 0.5,
      density: 0.001,
    };
  },

  /** Rubber cushion. */
  cushion(): PoolBodyOptions {
    return {
      mass: Infinity, // Cushions are static
      restitution: BALL_CUSHION_RESTITUTION,
      friction: BALL_CUSHION_FRICTION,
      frictionStatic: 1,
      density: 0.002,
    };
  },
} as const;

/**
 * Creates a Matter.js circle body for a pool ball.
 * Configures mass, restitution, and friction for realistic collisions.
 */
export function createBallBody(
  x: number,
  y: number,
  options: {
    isCue?: boolean;
    customMass?: number;
    customRestitution?: number;
  } = {},
): Matter.Body {
  const material = options.isCue ? Materials.cueBall() : Materials.poolBall();

  const body = Matter.Bodies.circle(x, y, BALL_RADIUS, {
    restitution: options.customRestitution ?? material.restitution,
    friction: material.friction,
    frictionStatic: material.frictionStatic,
    frictionAir: 0.001, // Air drag (very low for smooth balls)
    density: material.density,
    sleepThreshold: 60,
    label: options.isCue ? 'cue-ball' : 'object-ball',
  });

  // Override mass if specified
  if (options.customMass !== undefined) {
    Matter.Body.setMass(body, options.customMass);
  } else {
    Matter.Body.setMass(body, material.mass);
  }

  return body;
}

/**
 * Creates a Matter.js rectangle body for a table cushion.
 * Cushions are static (infinite mass) with rubber restitution.
 */
export function createCushionBody(
  x: number,
  y: number,
  width: number,
  height: number,
): Matter.Body {
  return Matter.Bodies.rectangle(x, y, width, height, {
    isStatic: true,
    restitution: BALL_CUSHION_RESTITUTION,
    friction: BALL_CUSHION_FRICTION,
    frictionStatic: 1,
    label: 'cushion',
  });
}
