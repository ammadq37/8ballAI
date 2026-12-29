import Matter from 'matter-js';
import { TABLE, type PhysicsWorld } from './engine';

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
      // cue ball counter-deflected the other way
      const kick = spin.x * impactSpeed * 0.4;
      wake(body);
      Body.setVelocity(body, {
        x: body.velocity.x - ny * kick,
        y: body.velocity.y + nx * kick,
      });
      wake(cue);
      Body.setVelocity(cue, {
        x: cue.velocity.x + ny * kick * 0.4,
        y: cue.velocity.y - nx * kick * 0.4,
      });
    }

    if (spin.y !== 0) {
      const kick = spin.y * impactSpeed * 0.6;
      wake(cue);
      Body.setVelocity(cue, {
        x: cue.velocity.x + (preVelocity.x / impactSpeed) * kick,
        y: cue.velocity.y + (preVelocity.y / impactSpeed) * kick,
      });
    }

    clearSpin(spin); // spin is consumed on first ball contact
    return;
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
  wake(cue);
  Body.setVelocity(cue, {
    x: cue.velocity.x - contact.normal.y * kick,
    y: cue.velocity.y + contact.normal.x * kick,
  });
  spin.x = 0; // side spin consumed by the cushion; top/back spin remains
}
