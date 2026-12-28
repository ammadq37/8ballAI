import { fromCanvas } from '../render/renderer';
import { TABLE } from '../physics/engine';

export interface AimInput {
  angle: number;
  power: number;
  spinX: number;
  spinY: number;
}

export type ControlMode = 'aim' | 'power' | 'spin' | 'idle';

/**
 * Pointer control state machine.
 * - Drag on/near cue ball to aim (angle from cue ball to pointer).
 * - Pull back further = more power (distance mapped to 0..1).
 * - Spin widget: tap/drag on the spin circle to set spin.
 */
export class PointerControls {
  mode: ControlMode = 'idle';
  angle = 0;
  power = 0;
  spinX = 0;
  spinY = 0;
  private pointerId: number | null = null;
  private spinWidgetCenter: { x: number; y: number } | null = null;

  onPointerDown(x: number, y: number, cueBall: { x: number; y: number }, pointerId: number): boolean {
    // Convert to table coords
    const t = fromCanvas(x, y);
    const dx = t.x - cueBall.x;
    const dy = t.y - cueBall.y;
    const dist = Math.hypot(dx, dy);

    // Check if pointer is on the spin widget (offset to the right of cue ball)
    const widgetCenter = { x: cueBall.x + TABLE.ballRadius + 48, y: cueBall.y };
    const widgetDist = Math.hypot(t.x - widgetCenter.x, t.y - widgetCenter.y);
    if (widgetDist < 26) {
      this.mode = 'spin';
      this.pointerId = pointerId;
      this.spinWidgetCenter = widgetCenter;
      this.updateSpin(t.x, t.y);
      return true;
    }

    // Otherwise start aiming if near cue ball
    if (dist < TABLE.ballRadius * 6) {
      this.mode = 'aim';
      this.pointerId = pointerId;
      this.updateAim(t.x, t.y, cueBall);
      return true;
    }
    return false;
  }

  onPointerMove(x: number, y: number, cueBall: { x: number; y: number }): void {
    if (this.pointerId === null) return;
    const t = fromCanvas(x, y);
    if (this.mode === 'aim') {
      this.updateAim(t.x, t.y, cueBall);
    } else if (this.mode === 'spin' && this.spinWidgetCenter) {
      this.updateSpin(t.x, t.y);
    }
  }

  onPointerUp(): void {
    if (this.mode === 'aim' && this.power > 0.02) {
      // Keep power set; shooting is triggered separately
    }
    this.mode = 'idle';
    this.pointerId = null;
    this.spinWidgetCenter = null;
  }

  private updateAim(px: number, py: number, cueBall: { x: number; y: number }): void {
    const dx = px - cueBall.x;
    const dy = py - cueBall.y;
    // Cue shoots opposite to pointer direction (pull back and release)
    this.angle = Math.atan2(-dy, -dx);
    const dist = Math.hypot(dx, dy);
    const maxDist = 160;
    this.power = Math.max(0, Math.min(1, (dist - TABLE.ballRadius) / maxDist));
  }

  private updateSpin(px: number, py: number): void {
    if (!this.spinWidgetCenter) return;
    const dx = (px - this.spinWidgetCenter.x) / 16;
    const dy = (py - this.spinWidgetCenter.y) / 16;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      this.spinX = dx / len;
      this.spinY = dy / len;
    } else {
      this.spinX = dx;
      this.spinY = dy;
    }
  }

  resetSpin(): void {
    this.spinX = 0;
    this.spinY = 0;
  }

  resetPower(): void {
    this.power = 0;
  }
}
