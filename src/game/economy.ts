import type { Player } from './state';
import { findCloth, findCue } from '../data/shop';

export const WIN_REWARD = 500;
export const LOSS_REWARD = 100;
export const WIN_STREAK_BONUS = 200;

export function awardWin(player: Player, streak: number): number {
  let reward = WIN_REWARD;
  if (streak >= 2) reward += WIN_STREAK_BONUS;
  player.wallet += reward;
  return reward;
}

export function awardLoss(player: Player): number {
  player.wallet += LOSS_REWARD;
  return LOSS_REWARD;
}

export function buyCloth(player: Player, clothId: string): { ok: boolean; message: string } {
  const cloth = findCloth(clothId);
  if (player.ownedCloths.includes(clothId)) {
    return { ok: false, message: 'Already owned' };
  }
  if (player.wallet < cloth.price) {
    return { ok: false, message: 'Not enough coins' };
  }
  player.wallet -= cloth.price;
  player.ownedCloths.push(clothId);
  return { ok: true, message: `Bought ${cloth.name}!` };
}

export function buyCue(player: Player, cueId: string): { ok: boolean; message: string } {
  const cue = findCue(cueId);
  if (player.ownedCues.includes(cueId)) {
    return { ok: false, message: 'Already owned' };
  }
  if (player.wallet < cue.price) {
    return { ok: false, message: 'Not enough coins' };
  }
  player.wallet -= cue.price;
  player.ownedCues.push(cueId);
  return { ok: true, message: `Bought ${cue.name}!` };
}

export function equipCloth(player: Player, clothId: string): boolean {
  if (!player.ownedCloths.includes(clothId)) return false;
  player.activeCloth = clothId;
  return true;
}

export function equipCue(player: Player, cueId: string): boolean {
  if (!player.ownedCues.includes(cueId)) return false;
  player.activeCue = cueId;
  return true;
}
