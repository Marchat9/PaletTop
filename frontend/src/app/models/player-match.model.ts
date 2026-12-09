export interface PlayerMatchTeamDto {
  id: string;
  number: number;
  name: string | null;
}

export interface PlayerMatchDto {
  id: string;
  status: string;
  isBye: boolean;
  /** A bye worth one win (tournaments): shown as an exempt win. */
  byeWin?: boolean;
  scoreA: number;
  scoreB: number;
  /** Points to win this match when they differ from the tournament's (a bracket final). */
  targetScore?: number | null;
  plateNumber: number | null;
  teamA: PlayerMatchTeamDto;
  teamB: PlayerMatchTeamDto | null;
  startedAt: string | null;
  finishedAt: string | null;
  duration: number | null;
  session: { id: string; sessionNumber: number };
}

export interface MatchHistoryDto {
  matchId: string;
  sessionNumber: number;
  teamNumber: number;
  teamName: string | null;
  teamScore: number;
  /** Null for a bye. */
  opponentNumber: number | null;
  opponentName: string | null;
  opponentScore: number;
  outcome: 'win' | 'draw' | 'loss' | 'bye';
  /** A bye worth one win (tournaments): shown as an exempt win. */
  byeWin?: boolean;
}
