import Matter from 'matter-js';
import { TABLE, PHYSICS, actualVelocity, actualAngularVelocity, type PhysicsWorld } from './engine';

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
 *   centers) and counter-deflects the cue ball — this is "throw"
 * - top/back spin pushes the cue ball along the original shot direction:
 *   follow through (positive) or draw back (negative)
 *
 * Spin strength scales with impact speed: a soft touch barely transfers
 * spin, a firm hit transfers it strongly. Spin is only partially consumed
 * on glancing blows and fully consumed on solid contact.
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

    // Cut angle: how glancing the hit is. 0 = full frontal, 1 = pure edge.
    // Glancing hits transfer less follow/draw but more side-spin throw.
    const shotDirX = preVelocity.x / impactSpeed;
    const shotDirY = preVelocity.y / impactSpeed;
    const alignment = shotDirX * nx + shotDirY * ny; // cos of cut angle
    const cutFactor = 1 - Math.max(0, Math.min(1, alignment)); // 0 straight, ~1 thin cut

    if (spin.x !== 0) {
      // Side spin (english): the spinning cue ball grips the object ball
      // briefly at contact, throwing it tangentially. Throw is stronger on
      // slower, straighter hits (more contact time) and weaker on fast
      // thin cuts. The cue ball counter-deflects (throw-back).
      const contactTime = 1 / (1 + impactSpeed * 0.15); // slower = more grip
      const throwScale = contactTime * (1 - cutFactor * 0.4);
      const kick = spin.x * impactSpeed * 0.35 * throwScale;
      const bodyVel = actualVelocity(body);
      wake(body);
      Body.setVelocity(body, {
        x: bodyVel.x - ny * kick,
        y: bodyVel.y + nx * kick,
      });
      // Cue ball counter-deflection (smaller than the object ball kick)
      const cueVel = actualVelocity(cue);
      wake(cue);
      Body.setVelocity(cue, {
        x: cueVel.x + ny * kick * 0.35,
        y: cueVel.y - nx * kick * 0.35,
      });
      // Impart visible spin on the object ball from the tangential drag
      Body.setAngularVelocity(body, actualAngularVelocity(body) - spin.x * impactSpeed * 0.04);
    }

    if (spin.y !== 0) {
      // Follow/draw: surviving top/back spin on the cue ball re-grips the
      // cloth after contact and pushes the cue ball forward (follow) or
      // back (draw) along the ORIGINAL shot direction. Strength scales
      // with how square the hit was — thin cuts kill most follow/draw.
      const squareFactor = Math.max(0, alignment); // 1 = straight, 0 = thin cut
      const kick = spin.y * impactSpeed * 0.55 * squareFactor;
      const cueVel = actualVelocity(cue);
      wake(cue);
      Body.setVelocity(cue, {
        x: cueVel.x + shotDirX * kick,
        y: cueVel.y + shotDirY * kick,
      });
    }

    clearSpin(spin); // spin is consumed on first ball contact
    return;
  }
}

/**
 * Throw effect between any two colliding balls: tiny tangential velocity
 * transfer from contact friction, independent of the cue ball's spin
 * widget. Real pool balls throw slightly on every cut shot. Call after
 * each physics step with all balls' pre-step velocities.
 */
export function applyThrowEffect(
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

      const va = preVelocities.get(idA);
      const vb = preVelocities.get(idB);
      if (!va || !vb) continue;
      const speedA = Math.hypot(va.x, va.y);
      const speedB = Math.hypot(vb.x, vb.y);
      if (speedA < 0.5 && speedB < 0.5) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      // Tangent to the line of centers
      const tx = -ny;
      const ty = nx;

      // Relative tangential velocity at the contact point drives throw
      const relTangent = (va.x - vb.x) * tx + (va.y - vb.y) * ty;
      if (Math.abs(relTangent) < 0.3) continue;

      const throw_ = relTangent * PHYSICS.throwEffect;
      // The faster ball drags the slower one along its tangential direction
      if (speedA > speedB) {
        const vbNow = actualVelocity(b);
        wake(b);
        Body.setVelocity(b, { x: vbNow.x + tx * throw_, y: vbNow.y + ty * throw_ });
        const vaNow = actualVelocity(a);
        wake(a);
        Body.setVelocity(a, { x: vaNow.x - tx * throw_ * 0.5, y: vaNow.y - ty * throw_ * 0.5 });
      } else {
        const vaNow = actualVelocity(a);
        wake(a);
        Body.setVelocity(a, { x: vaNow.x - tx * throw_, y: vaNow.y - ty * throw_ });
        const vbNow = actualVelocity(b);
        wake(b);
        Body.setVelocity(b, { x: vbNow.x + tx * throw_ * 0.5, y: vbNow.y + ty * throw_ * 0.5 });
      }
    }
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
 * Keeps balls visibly rotating as they roll: rolling without slipping means
 * angular velocity = v / r. The renderer rotates each ball by body.angle,
 * which Matter.js integrates from angular velocity. Stronger spin from
 * impacts and side spin is preserved above the rolling baseline.
 */
export function applyRollingRotation(world: PhysicsWorld): void {
  for (const body of world.ballBodies.values()) {
    const v = actualVelocity(body);
    const speed = Math.hypot(v.x, v.y);
    if (speed < 0.3) continue;
    // Rolling without slipping: omega = v / r. Scaled down slightly so the
    // rotation reads clearly at game speeds without strobing.
    const target = (speed / TABLE.ballRadius) * 0.35;
    const current = actualAngularVelocity(body);
    if (Math.abs(current) < target * 0.5) {
      // Roll direction: ball rolling +x spins clockwise (negative angle
      // in canvas coords where +y is down). Derive sign from velocity
      // crossed with the up vector for a top-down view.
      const rollSign = v.x >= 0 ? 1 : -1;
      const sign = current === 0 ? rollSign : Math.sign(current);
      Body.setAngularVelocity(body, sign * target);
    }
  }
}

/**
 * Call after a physics step in which the cue ball hit a cushion.
 * Side spin (english) grabs the cushion and kicks the cue ball sideways,
 * changing the rebound angle — running english speeds the ball up along
 * the rail, reverse english slows it. Top/back spin also affects the
 * rebound: follow spin makes the ball come off the rail hotter, draw
 * spin kills some of the rebound.
 */
export function applySpinOnRailContact(
  cue: Matter.Body,
  contact: RailContact,
  spin: SpinState,
): void {
  if (contact.speed < 0.5) return;
  const v = actualVelocity(cue);
  const grab = PHYSICS.cushionSpinGrab;

  if (spin.x !== 0) {
    // Tangential kick along the rail face. The normal points from the
    // cushion toward the ball, so the rail tangent is (-normal.y, normal.x).
    const kick = spin.x * contact.speed * grab;
    wake(cue);
    Body.setVelocity(cue, {
      x: v.x - contact.normal.y * kick,
      y: v.y + contact.normal.x * kick,
    });
    spin.x = 0; // side spin consumed by the cushion
  }

  if (spin.y !== 0) {
    // Top/back spin modulates rebound speed along the outgoing normal:
    // follow (positive) adds a little pace, draw (negative) deadens it.
    const speedNow = Math.hypot(v.x, v.y);
    if (speedNow > 0.01) {
      const boost = 1 + spin.y * 0.12;
      wake(cue);
      Body.setVelocity(cue, { x: v.x * boost, y: v.y * boost });
    }
    spin.y *= 0.5; // cushions bleed off top/back spin but don't fully consume it
  }
}
