import type { GameState } from './state';
import { otherPlayer } from './state';

export type ShotOutcome =
  | { type: 'continue' }
  | { type: 'switch' }
  | { type: 'foul'; reason: string }
  | { type: 'win'; winner: 0 | 1 }
  | { type: 'lose'; winner: 0 | 1 };

export function ballGroupOf(id: number): 'solid' | 'stripe' | 'eight' | 'cue' {
  if (id === 0) return 'cue';
  if (id === 8) return 'eight';
  return id >= 9 ? 'stripe' : 'solid';
}

export function groupMatches(group: 'solids' | 'stripes', id: number): boolean {
  const g = ballGroupOf(id);
  return group === 'solids' ? g === 'solid' : g === 'stripe';
}

export const OBJECT_BALL_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

/**
 * Evaluate the outcome of a shot after all balls have stopped.
 * Mutates state: assigns groups on open table, updates pocketedEver.
 */
export function evaluateShot(
  state: GameState,
  pocketedThisShot: number[],
  cueBallPocketed: boolean,
  firstContactId: number | null,
): ShotOutcome {
  const player = state.players[state.currentPlayer];
  const opponent = state.players[otherPlayer(state.currentPlayer)];
  const group = player.group;

  // Record cumulative pocketed (object balls only)
  for (const id of pocketedThisShot) {
    if (id !== 0 && !state.pocketedEver.includes(id)) {
      state.pocketedEver.push(id);
    }
  }

  // Foul: cue ball pocketed
  if (cueBallPocketed) {
    state.winStreak = 0;
    return { type: 'foul', reason: `${player.name} pocketed the cue ball — ball in hand` };
  }

  // Foul: no contact with any object ball
  if (firstContactId === null) {
    state.winStreak = 0;
    return { type: 'foul', reason: `${player.name} missed all balls` };
  }

  // Foul: wrong first contact when table is closed
  if (!state.tableOpen && group !== 'open') {
    const contactGroup = ballGroupOf(firstContactId);
    const expected = group === 'solids' ? 'solid' : 'stripe';
    if (contactGroup !== expected) {
      state.winStreak = 0;
      return { type: 'foul', reason: `${player.name} hit the wrong group first` };
    }
  }

  const eightPocketed = pocketedThisShot.includes(8);

  if (eightPocketed) {
    state.winStreak = 0;
    if (state.tableOpen || group === 'open') {
      return { type: 'lose', winner: otherPlayer(state.currentPlayer) };
    }
    // Win only if player's group is fully cleared (including this shot)
    const ownRemaining = OBJECT_BALL_IDS.filter(
      (id) => id !== 8 && groupMatches(group, id) && !state.pocketedEver.includes(id),
    );
    if (ownRemaining.length === 0) {
      return { type: 'win', winner: state.currentPlayer };
    }
    return { type: 'lose', winner: otherPlayer(state.currentPlayer) };
  }

  // Assign groups on open table when a ball is legally pocketed
  if (state.tableOpen && pocketedThisShot.length > 0) {
    const g = ballGroupOf(pocketedThisShot[0]);
    if (g === 'solid' || g === 'stripe') {
      player.group = g === 'solid' ? 'solids' : 'stripes';
      opponent.group = g === 'solid' ? 'stripes' : 'solids';
      state.tableOpen = false;
      state.message = `${player.name} is ${player.group}! ${opponent.name} is ${opponent.group}.`;
    }
  }

  // Continue turn if player pocketed at least one of their own balls
  const pocketedOwn = pocketedThisShot.some((id) => {
    if (id === 8 || id === 0) return false;
    if (state.tableOpen || group === 'open') return true; // any object ball on open table
    return groupMatches(group, id);
  });

  if (pocketedOwn) {
    state.winStreak += 1;
    return { type: 'continue' };
  }

  state.winStreak = 0;
  return { type: 'switch' };
}

/** Balls of the given group still on the table */
export function remainingBalls(pocketedEver: number[], group: 'solids' | 'stripes'): number[] {
  return OBJECT_BALL_IDS.filter((id) => id !== 8 && groupMatches(group, id) && !pocketedEver.includes(id));
}
