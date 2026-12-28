/**
 * Physical constants for realistic pool ball simulation.
 * Values based on standard pool ball specifications (WPA/ BCA approved).
 */

/** Standard pool ball diameter in pixels (scaled for display). */
export const BALL_DIAMETER = 32;
export const BALL_RADIUS = BALL_DIAMETER / 2;

/** Standard pool ball mass in grams (approx 5.5 oz / 156g, scaled). */
export const BALL_MASS = 170;

/** Cue ball mass (slightly lighter than object balls in some sets). */
export const CUE_BALL_MASS = 165;

/**
 * Coefficient of restitution for ball-ball collisions.
 * Pool balls are nearly elastic (phenolic resin on phenolic resin).
 * Range: 0.0 (perfectly inelastic) to 1.0 (perfectly elastic).
 * Realistic value: ~0.94-0.96
 */
export const BALL_BALL_RESTITUTION = 0.95;

/**
 * Coefficient of restitution for ball-cushion collisions.
 * Cushions are rubber, less elastic than ball-ball.
 * Realistic value: ~0.72-0.80
 */
export const BALL_CUSHION_RESTITUTION = 0.75;

/**
 * Friction between ball and cloth.
 * TODO: Implement rolling resistance / cloth friction (deferred).
 */
export const BALL_CLOTH_FRICTION = 0.01;

/** Friction between ball and cushion rubber. */
export const BALL_CUSHION_FRICTION = 0.4;

/** Friction between ball and ball (very low, smooth surfaces). */
export const BALL_BALL_FRICTION = 0.02;

/** Gravity scale — pool tables are flat, so gravity is zero for rolling balls. */
export const GRAVITY_SCALE = 0;

/** Position iterator iterations for physics solver accuracy. */
export const POSITION_ITERATIONS = 8;

/** Velocity iterator iterations for physics solver accuracy. */
export const VELOCITY_ITERATIONS = 6;

/** Constraint iterations for physics solver accuracy. */
export const CONSTRAINT_ITERATIONS = 2;

/** Sleep threshold — balls stop being simulated below this speed. */
export const SLEEP_THRESHOLD = 0.05;

/** Table dimensions in pixels. */
export const TABLE_WIDTH = 800;
export const TABLE_HEIGHT = 400;
export const CUSHION_WIDTH = 20;

/** Pocket radius in pixels. */
export const POCKET_RADIUS = 22;
