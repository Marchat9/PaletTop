import { TeamRosters } from 'src/app/models/team-roster.model';
import { AdminMatchGroup, AdminMatchView } from 'src/app/models/admin-match.model';
import { teamDisplayName, teamLabelParts } from 'src/app/utils/team-label.util';
import { DEFAULT_TEAM_DISPLAY, TeamDisplayMode } from 'src/app/models/team-display.model';
import { MatchPoolGroup, SessionMatchDto } from 'src/app/models/matches-session.model';
import { TrainingMatchDto } from 'src/app/store/training/training.models';
import { teamLabel } from 'src/app/utils/training-team.util';

/** Matches of a tournament round by pool or bracket, each sorted by plate. */
export function computeMatchGroups(matches: SessionMatchDto[]): MatchPoolGroup[] {
  const sorted = [...matches].sort(
    (a, b) => (a.plateNumber ?? Infinity) - (b.plateNumber ?? Infinity),
  );

  const noGroupKey: string = 'no-group';
  const groupMap = new Map<string, MatchPoolGroup>();

  for (const match of sorted) {
    const key: string =
      match.group?.name ??
      (Number.isInteger(match.poolNumber) ? `Poule ${match.poolNumber}` : noGroupKey);

    const order: number =
      match.group?.order ??
      (Number.isInteger(match.poolNumber) ? match.poolNumber! : groupMap.size);

    const label: string | null = match.group ? match.group.label : key !== noGroupKey ? key : null;

    if (!groupMap.has(key)) {
      groupMap.set(key, { label, order, matches: [] });
    }
    groupMap.get(key)!.matches.push(match);
  }

  const groups = [...groupMap.values()].sort((a, b) => a.order - b.order);
  // A single pool is the whole round: its « Poule 1 » label says nothing.
  const isSinglePool = groups.length === 1 && !sorted[0]?.group;
  return isSinglePool ? [{ ...groups[0], label: null }] : groups;
}

export function toAdminMatchView(
  match: SessionMatchDto,
  rosters: TeamRosters = new Map(),
  teamDisplay: TeamDisplayMode = DEFAULT_TEAM_DISPLAY,
): AdminMatchView {
  const a = teamLabelParts(match.teamA, teamDisplay, rosters);
  const b = match.teamB ? teamLabelParts(match.teamB, teamDisplay, rosters) : undefined;
  return {
    id: match.id,
    status: match.status,
    isBye: match.isBye,
    byeWin: !!match.byeWin,
    plateNumber: match.plateNumber,
    teamA: teamDisplayName(match.teamA),
    teamB: match.teamB ? teamDisplayName(match.teamB) : null,
    playersA: a.players,
    playersB: b?.players,
    numberA: a.number,
    numberB: b?.number,
    hideNameA: a.hideName,
    hideNameB: b?.hideName,
    scoreA: match.scoreA,
    scoreB: match.scoreB,
    targetScore: match.targetScore ?? null,
    startedAt: match.startedAt,
    finishedAt: match.finishedAt,
  };
}

/** Matches of a tournament round, by pool or bracket. */
export function toTournamentAdminMatchGroups(
  matches: SessionMatchDto[],
  rosters: TeamRosters = new Map(),
  teamDisplay: TeamDisplayMode = DEFAULT_TEAM_DISPLAY,
): AdminMatchGroup[] {
  return computeMatchGroups(matches).map((group) => ({
    label: group.label,
    matches: group.matches.map((match) => toAdminMatchView(match, rosters, teamDisplay)),
  }));
}

/** A training round has neither pools nor brackets: one group, by plate, byes last. */
export function toTrainingAdminMatchGroups(matches: TrainingMatchDto[]): AdminMatchGroup[] {
  if (matches.length === 0) {
    return [];
  }
  const sorted = [...matches].sort(
    (a, b) => (a.plateNumber ?? Infinity) - (b.plateNumber ?? Infinity),
  );
  return [
    {
      label: null,
      matches: sorted.map((match) => ({
        id: match.id,
        status: match.status,
        isBye: match.isBye,
        isRest: match.isBye,
        plateNumber: match.plateNumber ?? null,
        teamA: teamLabel(match.teamA),
        teamB: match.teamB ? teamLabel(match.teamB) : null,
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        startedAt: match.startedAt ?? null,
        finishedAt: match.finishedAt ?? null,
      })),
    },
  ];
}
