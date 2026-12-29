import Matter from 'matter-js';
import { TABLE, actualVelocity, actualAngularVelocity, type PhysicsWorld } from './engine';

const { Body, Sleeping } = Matter;

export interface SpinState {
  /** Side spin -1..1: deflects object balls sideways, kicks off cushions */
  x: number;
  /** Top/back spin -1..1: positive = follow through, negative = draw back */
  y: number;
}

export interface RailContact {
  /** Collision normal pointing from the cushion toward the cue ball */
  normal: { x: number; y: number };
  /** Cue ball speed at impact */
  speed: number;
}

export function createSpinState(): SpinState {
  return { x: 0, y: 0 };
}

export function setSpin(state: SpinState, x: number, y: number): void {
  state.x = Math.max(-1, Math.min(1, x));
  state.y = Math.max(-1, Math.min(1, y));
}

export function clearSpin(state: SpinState): void {
  state.x = 0;
  state.y = 0;
}

function wake(body: Matter.Body): void {
  Sleeping.set(body, false);
}

/**
 * Call after each physics step with the cue ball's pre-step velocity.
 * When the cue ball touches an object ball while spin is active, applies
 * the spin effects and consumes the spin:
 * - side spin kicks the object ball sideways (tangential to the line of
 *   centers) and counter-deflects the cue ball
 * - top/back spin pushes the cue ball along the original shot direction:
 *   follow through (positive) or draw back (negative)
 */
export function applySpinOnBallContact(
  world: PhysicsWorld,
  spin: SpinState,
  preVelocity: { x: number; y: number } | null,
): void {
  if (!preVelocity || (spin.x === 0 && spin.y === 0)) return;
  const cue = world.ballBodies.get(0);
  if (!cue) return;
  const impactSpeed = Math.hypot(preVelocity.x, preVelocity.y);
  if (impactSpeed < 0.5) return;

  for (const [id, body] of world.ballBodies.entries()) {
    if (id === 0) continue;
    const dx = body.position.x - cue.position.x;
    const dy = body.position.y - cue.position.y;
    const dist = Math.hypot(dx, dy);
    if (dist > TABLE.ballRadius * 2 + 3 || dist < 0.001) continue;

    const nx = dx / dist;
    const ny = dy / dist;

    if (spin.x !== 0) {
      // Tangent to the line of centers; object ball kicked one way,
      // cue ball counter-deflected the other way. Read actual velocity
      // (position delta) so the collision impulse is preserved.
      const kick = spin.x * impactSpeed * 0.4;
      const bodyVel = actualVelocity(body);
      wake(body);
      Body.setVelocity(body, {
        x: bodyVel.x - ny * kick,
        y: bodyVel.y + nx * kick,
      });
      const cueVel = actualVelocity(cue);
      wake(cue);
      Body.setVelocity(cue, {
        x: cueVel.x + ny * kick * 0.4,
        y: cueVel.y - nx * kick * 0.4,
      });
    }

    if (spin.y !== 0) {
      const kick = spin.y * impactSpeed * 0.6;
      const cueVel = actualVelocity(cue);
      wake(cue);
      Body.setVelocity(cue, {
        x: cueVel.x + (preVelocity.x / impactSpeed) * kick,
        y: cueVel.y + (preVelocity.y / impactSpeed) * kick,
      });
    }

    clearSpin(spin); // spin is consumed on first ball contact
    return;
  }
}

/**
 * Gives struck object balls a visible spin based on the tangential component
 * of the impact: off-center hits impart spin, center hits impart none.
 * Call after each physics step with all balls' pre-step velocities.
 * The cue ball is excluded — its spin comes from the spin widget and rolling.
 */
export function applyImpactSpin(
  world: PhysicsWorld,
  preVelocities: Map<number, { x: number; y: number }>,
): void {
  const balls = [...world.ballBodies.entries()];
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const [idA, a] = balls[i];
      const [idB, b] = balls[j];
      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist > TABLE.ballRadius * 2 + 3 || dist < 0.001) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Tangent to the line of centers
      const tx = -ny;
      const ty = nx;
      applyOne(idB, b, preVelocities.get(idA), tx, ty);
      applyOne(idA, a, preVelocities.get(idB), -tx, -ty);
    }
  }
}

function applyOne(
  targetId: number,
  target: Matter.Body,
  strikerPreVelocity: { x: number; y: number } | undefined,
  tx: number,
  ty: number,
): void {
  if (targetId === 0 || !strikerPreVelocity) return;
  const tangentSpeed = strikerPreVelocity.x * tx + strikerPreVelocity.y * ty;
  if (Math.abs(tangentSpeed) < 0.5) return; // center hit -> no spin
  if (Math.abs(target.angularVelocity) > 0.3 || Math.abs(actualAngularVelocity(target)) > 0.3) return; // preserve stronger spin
  wake(target);
  Body.setAngularVelocity(target, tangentSpeed * 0.08);
}

/**
 * Keeps balls visibly rotating as they roll: ensures moving balls have at
 * least a gentle angular velocity, while preserving stronger spin generated
 * by impacts and side spin. Matter.js integrates body.angle from this, and
 * the renderer rotates each ball by it.
 */
export function applyRollingRotation(world: PhysicsWorld): void {
  for (const body of world.ballBodies.values()) {
    const v = actualVelocity(body);
    const speed = Math.hypot(v.x, v.y);
    if (speed < 0.3) continue;
    const target = (speed / TABLE.ballRadius) * 0.5;
    const current = actualAngularVelocity(body);
    if (Math.abs(current) < target * 0.5) {
      const sign = current === 0 ? 1 : Math.sign(current);
      Body.setAngularVelocity(body, sign * target);
    }
  }
}

/**
 * Call after a physics step in which the cue ball hit a cushion.
 * Side spin kicks the cue ball sideways off the cushion, changing the
 * rebound angle. Top/back spin is unaffected by cushions.
 */
export function applySpinOnRailContact(
  cue: Matter.Body,
  contact: RailContact,
  spin: SpinState,
): void {
  if (spin.x === 0 || contact.speed < 0.5) return;
  const kick = spin.x * contact.speed * 0.35;
  const v = actualVelocity(cue);
  wake(cue);
  Body.setVelocity(cue, {
    x: v.x - contact.normal.y * kick,
    y: v.y + contact.normal.x * kick,
  });
  spin.x = 0; // side spin consumed by the cushion; top/back spin remains
}
