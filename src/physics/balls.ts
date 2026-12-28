import { TABLE } from './engine';

export interface BallDef {
  id: number; // 0 = cue, 1-8 solids, 9-15 stripes
  color: string;
  stripe: boolean;
  name: string;
}

export const BALL_DEFS: BallDef[] = [
  { id: 0, color: '#f8f8f8', stripe: false, name: 'Cue' },
  { id: 1, color: '#f2c218', stripe: false, name: 'Yellow' },
  { id: 2, color: '#1a4a9a', stripe: false, name: 'Blue' },
  { id: 3, color: '#c82828', stripe: false, name: 'Red' },
  { id: 4, color: '#5a2a8a', stripe: false, name: 'Purple' },
  { id: 5, color: '#e87a1a', stripe: false, name: 'Orange' },
  { id: 6, color: '#1a7a3a', stripe: false, name: 'Green' },
  { id: 7, color: '#7a1a1a', stripe: false, name: 'Maroon' },
  { id: 8, color: '#141414', stripe: false, name: 'Eight' },
  { id: 9, color: '#f2c218', stripe: true, name: 'Yellow Stripe' },
  { id: 10, color: '#1a4a9a', stripe: true, name: 'Blue Stripe' },
  { id: 11, color: '#c82828', stripe: true, name: 'Red Stripe' },
  { id: 12, color: '#5a2a8a', stripe: true, name: 'Purple Stripe' },
  { id: 13, color: '#e87a1a', stripe: true, name: 'Orange Stripe' },
  { id: 14, color: '#1a7a3a', stripe: true, name: 'Green Stripe' },
  { id: 15, color: '#7a1a1a', stripe: true, name: 'Maroon Stripe' },
];

export function ballDef(id: number): BallDef {
  return BALL_DEFS[id] ?? BALL_DEFS[0];
}

// Standard 8-ball rack triangle near the foot of the table
export function rackPositions(): { id: number; x: number; y: number }[] {
  const { width: W, height: H, ballRadius: R } = TABLE;
  const spacing = R * 2.05;
  const rackX = W * 0.75; // foot spot area
  const rackY = H / 2;

  // Triangle rows: 1, 2, 3, 4, 5 balls
  // Row 0 (apex, closest to center): 8 ball... actually apex is typically a corner stone
  // Standard rack: 8 ball in center of 3rd row, corners of back row one solid one stripe
  const layout = [
    [1], // apex - will be replaced; we use standard: apex any, 8 in middle of row 3
    [9, 2],
    [10, 8, 3],
    [11, 12, 4, 13],
    [5, 14, 6, 15, 7],
  ];

  const positions: { id: number; x: number; y: number }[] = [];
  for (let row = 0; row < layout.length; row++) {
    for (let i = 0; i < layout[row].length; i++) {
      const id = layout[row][i];
      const x = rackX + row * spacing * 0.87; // cos(30°)
      const y = rackY + (i - (layout[row].length - 1) / 2) * spacing;
      positions.push({ id, x, y });
    }
  }
  return positions;
}

export function cueBallStart(): { x: number; y: number } {
  const { width: W, height: H } = TABLE;
  return { x: W * 0.25, y: H / 2 };
}
