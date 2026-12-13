import { Nullable } from './nullable.model';

/** A match of the round as the spectator screens show it, tournament or training. */
export interface LiveMatchView {
  id: string;
  /** PENDING, ONGOING, ENDED (score entered, awaiting validation) or VALIDATED. */
  status: string;
  isBye: boolean;
  /** A bye worth one win (tournaments): shown as an exempt win. */
  byeWin?: boolean;
  /** A training player resting this round: worth nothing, shown as a rest. */
  isRest?: boolean;
  plateNumber: Nullable<number>;
  /** Pool or bracket of a structured tournament (« Principale », « Consolante A »...). */
  groupLabel: Nullable<string>;
  teamA: string;
  teamB: Nullable<string>;
  /** Player names under each team; absent when they are not shown. */
  playersA?: string[];
  playersB?: string[];
  /** Team numbers for their badge; absent when the display mode shows none. */
  numberA?: number;
  numberB?: number;
  /** The names give way to the players (and number) of the team. */
  hideNameA?: boolean;
  hideNameB?: boolean;
  scoreA: number;
  scoreB: number;
  /** When the match started and ended, for its timer; null while not started. */
  startedAt: Nullable<string>;
  finishedAt: Nullable<string>;
}

/**
 * Where the spectator screen stands:
 * - `waiting`: nothing started yet;
 * - `live`: a match of the current round is still to be validated;
 * - `break`: every match of the current round is validated, the next one is not launched;
 * - `finished`: the tournament or the session is over.
 */
export type SpectatorPhase = 'waiting' | 'live' | 'break' | 'finished';
