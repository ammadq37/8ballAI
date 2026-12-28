import { CLOTH_DESIGNS, CUE_DESIGNS, type ClothDesign, type CueDesign } from './cosmetics';

export type ShopItem =
  | { kind: 'cloth'; item: ClothDesign }
  | { kind: 'cue'; item: CueDesign };

export function getShopItems(): ShopItem[] {
  return [
    ...CLOTH_DESIGNS.filter((c) => c.price > 0).map((item) => ({ kind: 'cloth' as const, item })),
    ...CUE_DESIGNS.filter((c) => c.price > 0).map((item) => ({ kind: 'cue' as const, item })),
  ];
}

export function findCloth(id: string): ClothDesign {
  return CLOTH_DESIGNS.find((c) => c.id === id) ?? CLOTH_DESIGNS[0];
}

export function findCue(id: string): CueDesign {
  return CUE_DESIGNS.find((c) => c.id === id) ?? CUE_DESIGNS[0];
}
