export interface ClothDesign {
  id: string;
  name: string;
  price: number;
  color: string;
  accentColor: string;
  feltNoise: number; // 0-1 visual noise amount
}

export interface CueDesign {
  id: string;
  name: string;
  price: number;
  shaftColor: string;
  buttColor: string;
  wrapColor: string;
  tipColor: string;
  pattern: 'solid' | 'stripes' | 'flame' | 'camo' | 'gold';
}

export const CLOTH_DESIGNS: ClothDesign[] = [
  { id: 'classic-green', name: 'Classic Green', price: 0, color: '#0a5c36', accentColor: '#0d7a47', feltNoise: 0.15 },
  { id: 'midnight-blue', name: 'Midnight Blue', price: 500, color: '#1a2a4a', accentColor: '#243a6a', feltNoise: 0.15 },
  { id: 'burgundy', name: 'Burgundy', price: 500, color: '#4a1a1a', accentColor: '#6a2a2a', feltNoise: 0.15 },
  { id: 'charcoal', name: 'Charcoal', price: 750, color: '#2a2a2a', accentColor: '#3a3a3a', feltNoise: 0.2 },
  { id: 'emerald', name: 'Emerald', price: 1000, color: '#0a4a2a', accentColor: '#0d6a3a', feltNoise: 0.1 },
  { id: 'royal-purple', name: 'Royal Purple', price: 1500, color: '#2a1a4a', accentColor: '#3a2a6a', feltNoise: 0.15 },
  { id: 'desert-sand', name: 'Desert Sand', price: 1000, color: '#8a7a5a', accentColor: '#9a8a6a', feltNoise: 0.25 },
  { id: 'obsidian', name: 'Obsidian', price: 2000, color: '#0a0a0a', accentColor: '#1a1a1a', feltNoise: 0.1 },
  { id: 'crimson', name: 'Crimson', price: 2500, color: '#6a0a0a', accentColor: '#8a1a1a', feltNoise: 0.15 },
  { id: 'gold', name: 'Gold Rush', price: 5000, color: '#6a5a1a', accentColor: '#8a7a2a', feltNoise: 0.1 },
];

export const CUE_DESIGNS: CueDesign[] = [
  { id: 'classic-wood', name: 'Classic Wood', price: 0, shaftColor: '#e8d4a8', buttColor: '#3a2a1a', wrapColor: '#1a1a1a', tipColor: '#4a6a8a', pattern: 'solid' },
  { id: 'ebony', name: 'Ebony', price: 300, shaftColor: '#e8d4a8', buttColor: '#0a0a0a', wrapColor: '#1a1a1a', tipColor: '#4a6a8a', pattern: 'solid' },
  { id: 'rosewood', name: 'Rosewood', price: 300, shaftColor: '#e8d4a8', buttColor: '#4a1a1a', wrapColor: '#2a1a1a', tipColor: '#4a6a8a', pattern: 'solid' },
  { id: 'maple', name: 'Maple', price: 200, shaftColor: '#f0e0c0', buttColor: '#c8a878', wrapColor: '#8a6a4a', tipColor: '#4a6a8a', pattern: 'solid' },
  { id: 'striped-pro', name: 'Striped Pro', price: 800, shaftColor: '#e8d4a8', buttColor: '#1a2a4a', wrapColor: '#0a0a0a', tipColor: '#4a6a8a', pattern: 'stripes' },
  { id: 'flame', name: 'Flame', price: 1200, shaftColor: '#e8d4a8', buttColor: '#6a1a0a', wrapColor: '#3a0a0a', tipColor: '#4a6a8a', pattern: 'flame' },
  { id: 'camo', name: 'Camo', price: 1000, shaftColor: '#e8d4a8', buttColor: '#3a4a2a', wrapColor: '#2a3a1a', tipColor: '#4a6a8a', pattern: 'camo' },
  { id: 'gold-edition', name: 'Gold Edition', price: 3000, shaftColor: '#f0e8d0', buttColor: '#6a5a1a', wrapColor: '#4a3a0a', tipColor: '#8a7a2a', pattern: 'gold' },
  { id: 'midnight', name: 'Midnight', price: 2000, shaftColor: '#d8c8a8', buttColor: '#0a0a2a', wrapColor: '#0a0a1a', tipColor: '#2a3a5a', pattern: 'solid' },
  { id: 'lava', name: 'Lava', price: 4000, shaftColor: '#e8d4a8', buttColor: '#2a0a0a', wrapColor: '#1a0505', tipColor: '#ff6a2a', pattern: 'flame' },
];

export const DEFAULT_CLOTH_ID = 'classic-green';
export const DEFAULT_CUE_ID = 'classic-wood';
