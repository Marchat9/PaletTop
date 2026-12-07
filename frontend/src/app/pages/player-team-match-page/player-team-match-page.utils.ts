import { TeamRosters } from 'src/app/models/team-roster.model';
import { MatchHistoryDto, PlayerMatchDto } from 'src/app/models/player-match.model';
import {
  PlayerMatchResult,
  PlayerMatchStatus,
  PlayerMatchView,
} from 'src/app/models/player-match-view.model';
import { teamDisplayName } from 'src/app/utils/team-label.util';

function teamLabelOrDash(team: PlayerMatchDto['teamB']): string {
  return team ? teamDisplayName(team) : '—';
}

export function historyToResults(history: MatchHistoryDto[]): PlayerMatchResult[] {
  return history.map((entry) => ({
    id: entry.matchId,
    label: `Match ${entry.sessionNumber}`,
    status: 'VALIDATED',
    myScore: entry.teamScore,
    // A bye has no opponent.
    opponentLabel:
      entry.opponentNumber === null
        ? '-'
        : teamDisplayName({ number: entry.opponentNumber, name: entry.opponentName }),
    opponentScore: entry.opponentScore,
    isBye: entry.outcome === 'bye',
    byeWin: !!entry.byeWin,
  }));
}

/** "En cours" would contradict a match not started yet, or one already validated. */
export function matchTitleOf(status: PlayerMatchStatus): string {
  if (status === 'PENDING') {
    return 'Prochain match';
  }
  return status === 'VALIDATED' ? 'Match terminé' : 'Match en cours';
}

/**
 * Projects the tournament match into the shared view: the player's team becomes "my side", and the
 * plate number acts as the subtitle - except when exempt, where the round places it better.
 */
export function toPlayerMatchView(
  match: PlayerMatchDto,
  teamId: string,
  rosters: TeamRosters = new Map(),
): PlayerMatchView {
  const iAmTeamA = match.teamA.id === teamId;
  const opponentId = iAmTeamA ? match.teamB?.id : match.teamA.id;

  return {
    id: match.id,
    status: match.status as PlayerMatchStatus,
    isBye: match.isBye,
    byeWin: !!match.byeWin,
    myLabel: iAmTeamA ? teamDisplayName(match.teamA) : teamLabelOrDash(match.teamB),
    opponentLabel: iAmTeamA ? teamLabelOrDash(match.teamB) : teamDisplayName(match.teamA),
    myPlayers: rosters.get(teamId),
    opponentPlayers: opponentId ? rosters.get(opponentId) : undefined,
    myScore: iAmTeamA ? match.scoreA : match.scoreB,
    opponentScore: iAmTeamA ? match.scoreB : match.scoreA,
    iAmTeamA,
    startedAt: match.startedAt,
    finishedAt: match.finishedAt,
    subtitle: match.isBye
      ? `Round ${match.session.sessionNumber}`
      : `Plaque N°${match.plateNumber ?? '—'}`,
  };
}
