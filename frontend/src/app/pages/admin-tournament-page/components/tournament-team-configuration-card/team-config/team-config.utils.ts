import { nextTeamNumber } from '../../../../../utils/team-name.util';
import { Nullable } from 'src/app/models/nullable.model';
import { TounamentTeamDto } from 'src/app/store/tournament/tournament.models';

export interface TeamPlayerFormValue {
  name: string;
  club: string;
}

export interface TeamEditFormValue {
  teamId: string;
  name: string;
  club?: string;
  players: TeamPlayerFormValue[];
}

export function generateDefaultPlayerRow(): TeamPlayerFormValue {
  return { name: '', club: '' };
}

export function toTeamEditFormValue(team: TounamentTeamDto): TeamEditFormValue {
  return {
    teamId: team.id,
    name: team.name,
    club: team.club,
    players: team.players.map((player) => ({ name: player.name, club: player.club ?? '' })),
  };
}

// Unique, comma-joined list of the team's players' clubs, for the team list's Club(s) column.
export function summarizeClubs(team: TounamentTeamDto): string {
  const clubs = new Set(
    team.players.map((player) => player.club?.trim()).filter((club): club is string => !!club),
  );
  return clubs.size ? Array.from(clubs).join(', ') : '—';
}

export function filterTeams(teams: TounamentTeamDto[], research: string): TounamentTeamDto[] {
  const search = research.trim().toLowerCase();
  if ((search ?? '').length === 0) {
    return teams;
  }

  return teams.filter((team) => {
    const teamText = `${team.name} ${team.code ?? ''}`.trim().toLowerCase();

    const playersText = team.players
      .map((player) => `${player.name} ${player.club ?? ''}`)
      .join(' ')
      .trim()
      .toLowerCase();

    return teamText.includes(search) || playersText.includes(search);
  });
}

// The team that appeared since `previousIds` was captured — how a just-created team (and its
// server-generated code) is recognised once the live tournament is refreshed.
export function findNewTeam(
  previousIds: ReadonlySet<string>,
  teams: TounamentTeamDto[],
): Nullable<TounamentTeamDto> {
  return teams.find((team) => !previousIds.has(team.id)) ?? null;
}

// The server-confirmed team for a creation submitted when `previousIds` was captured. Matched by
// the submitted name so a concurrently added team is not mistaken for it; a creation without a
// name is matched by the backend auto-name (`Équipe <n>`), or by being the only new team.
export function findCreatedTeam(
  previousIds: ReadonlySet<string>,
  teams: TounamentTeamDto[],
  submittedName: Nullable<string>,
): Nullable<TounamentTeamDto> {
  const newTeams = teams.filter((team) => !previousIds.has(team.id));
  const name = submittedName?.trim();
  if (name) {
    return findNewTeam(
      previousIds,
      newTeams.filter((team) => team.name.trim() === name),
    );
  }
  const previousNames = teams.filter((team) => previousIds.has(team.id)).map((team) => team.name);
  const autoName = `Équipe ${nextTeamNumber(previousNames)}`;
  return (
    newTeams.find((team) => team.name.trim() === autoName) ??
    (newTeams.length === 1 ? newTeams[0] : null)
  );
}
