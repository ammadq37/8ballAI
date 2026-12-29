import { TABLE } from '../physics/engine';

export interface BallPos {
  id: number;
  x: number;
  y: number;
}

export interface ShotPrediction {
  hitId: number;
  /** Cue ball center position at the moment of contact (table coords) */
  contactX: number;
  contactY: number;
  /** Unit direction the struck object ball will travel */
  objectDirX: number;
  objectDirY: number;
  /** Unit direction the cue ball will deflect after contact */
  cueDirX: number;
  cueDirY: number;
  /** Distance from cue ball center to contact along the aim line */
  hitDist: number;
}

/**
 * Ray-cast from the cue ball along the aim direction to find the first object
 * ball it will contact, then compute exit directions using ghost-ball geometry:
 * - the object ball travels along the line of centers at contact
 * - the cue ball deflects along the tangent (away from the object ball)
 * Returns null when no object ball is in the path.
 */
export function predictShot(
  cueX: number,
  cueY: number,
  aimAngle: number,
  balls: BallPos[],
): ShotPrediction | null {
  const dirX = Math.cos(aimAngle);
  const dirY = Math.sin(aimAngle);
  const contactDist = TABLE.ballRadius * 2;

  let best: ShotPrediction | null = null;

  for (const ball of balls) {
    if (ball.id === 0) continue;
    const dx = ball.x - cueX;
    const dy = ball.y - cueY;
    const t = dx * dirX + dy * dirY; // projection along aim
    if (t <= 0) continue; // behind the cue ball
    const perpSq = dx * dx + dy * dy - t * t;
    if (perpSq >= contactDist * contactDist) continue; // misses

    const hitDist = Math.max(0, t - Math.sqrt(contactDist * contactDist - perpSq));
    if (best && hitDist >= best.hitDist) continue; // nearest contact wins

    const contactX = cueX + dirX * hitDist;
    const contactY = cueY + dirY * hitDist;
    // Line of centers at contact (unit), from cue ball toward object ball
    let nx = ball.x - contactX;
    let ny = ball.y - contactY;
    const nLen = Math.hypot(nx, ny) || 1;
    nx /= nLen;
    ny /= nLen;
    // Tangent to the line of centers; cue ball deflects away from the object
    const tx = -ny;
    const ty = nx;
    const sign = dirX * tx + dirY * ty >= 0 ? 1 : -1;

    best = {
      hitId: ball.id,
      contactX,
      contactY,
      objectDirX: nx,
      objectDirY: ny,
      cueDirX: tx * sign,
      cueDirY: ty * sign,
      hitDist,
    };
  }

  return best;
}
