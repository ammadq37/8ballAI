import { fromCanvas } from '../render/renderer';
import { TABLE } from '../physics/engine';

export type ControlMode = 'aim' | 'spin' | 'idle';

/**
 * Pointer control state machine. Aim and power are decoupled:
 * - Drag anywhere on the table to aim (shot goes toward the pointer).
 * - Power is set independently via setPower()/onWheel() (slider, mouse wheel).
 * - Drag the spin widget (right of the cue ball) to add spin.
 * Releasing the pointer does NOT shoot — shooting is a separate action.
 */
export class PointerControls {
  mode: ControlMode = 'idle';
  angle = 0;
  power = 0.5;
  spinX = 0;
  spinY = 0;
  private pointerId: number | null = null;
  private spinWidgetCenter: { x: number; y: number } | null = null;

  onPointerDown(x: number, y: number, cueBall: { x: number; y: number }, pointerId: number): boolean {
    const t = fromCanvas(x, y);

    // Spin widget takes priority
    const widgetCenter = { x: cueBall.x + TABLE.ballRadius + 48, y: cueBall.y };
    const widgetDist = Math.hypot(t.x - widgetCenter.x, t.y - widgetCenter.y);
    if (widgetDist < 26) {
      this.mode = 'spin';
      this.pointerId = pointerId;
      this.spinWidgetCenter = widgetCenter;
      this.updateSpin(t.x, t.y);
      return true;
    }

    this.mode = 'aim';
    this.pointerId = pointerId;
    this.updateAim(t.x, t.y, cueBall);
    return true;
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
    this.mode = 'idle';
    this.pointerId = null;
    this.spinWidgetCenter = null;
  }

  /** Mouse wheel over the table adjusts power without affecting aim */
  onWheel(deltaY: number): void {
    this.setPower(this.power - deltaY * 0.001);
  }

  setPower(value: number): void {
    this.power = Math.max(0, Math.min(1, value));
  }

  private updateAim(px: number, py: number, cueBall: { x: number; y: number }): void {
    const dx = px - cueBall.x;
    const dy = py - cueBall.y;
    if (Math.hypot(dx, dy) < 4) return; // ignore jitter right on the ball
    this.angle = Math.atan2(dy, dx);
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
}
