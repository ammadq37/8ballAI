export type BallGroup = 'solids' | 'stripes' | 'open';

export interface Player {
  id: 0 | 1;
  name: string;
  group: BallGroup;
  wallet: number;
  ownedCloths: string[];
  ownedCues: string[];
  activeCloth: string;
  activeCue: string;
}

export type Phase =
  | 'aiming'
  | 'waiting'
  | 'shooting'
  | 'resolving'
  | 'gameover'
  | 'menu'
  | 'store';

export interface GameState {
  players: [Player, Player];
  currentPlayer: 0 | 1;
  phase: Phase;
  tableOpen: boolean; // true until groups are assigned
  winner: 0 | 1 | null;
  message: string;
  shotNumber: number;
  // balls pocketed this shot (for resolving)
  pocketedThisShot: number[];
  cueBallPocketed: boolean;
  firstContactLabel: string | null;
  pottedAfterContact: number[];
  // cumulative balls pocketed across the whole game (excludes cue ball)
  pocketedEver: number[];
  winStreak: number;
}

export const STARTING_WALLET = 1000;

export function createPlayer(id: 0 | 1, name: string): Player {
  return {
    id,
    name,
    group: 'open',
    wallet: STARTING_WALLET,
    ownedCloths: ['classic-green'],
    ownedCues: ['classic-wood'],
    activeCloth: 'classic-green',
    activeCue: 'classic-wood',
  };
}

export function createInitialState(): GameState {
  return {
    players: [createPlayer(0, 'Player 1'), createPlayer(1, 'Player 2')],
    currentPlayer: 0,
    phase: 'menu',
    tableOpen: true,
    winner: null,
    message: 'Welcome to 8ballAI!',
    shotNumber: 0,
    pocketedThisShot: [],
    cueBallPocketed: false,
    firstContactLabel: null,
    pottedAfterContact: [],
    pocketedEver: [],
    winStreak: 0,
  };
}

export function otherPlayer(p: 0 | 1): 0 | 1 {
  return p === 0 ? 1 : 0;
}

export function currentPlayer(state: GameState): Player {
  return state.players[state.currentPlayer];
}
