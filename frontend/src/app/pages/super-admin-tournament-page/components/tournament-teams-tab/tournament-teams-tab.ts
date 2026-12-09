import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { teamDisplayName } from 'src/app/utils/team-label.util';
import { SuperAdminTournamentTeamRowDto } from 'src/app/services/super-admin-tournament.service';
import { Card } from 'src/app/shared/card/card';
import { InputText } from 'src/app/shared/input-text/input-text';
import { normalizeSearch } from 'src/app/utils/normalize-search.util';

/** One line of the teams table, with its texts ready for the template. */
interface TeamRowView {
  id: string;
  name: string;
  code: string;
  players: string[];
  clubs: string;
  played: number;
  record: string;
  points: string;
}

const NONE = '—';

function toView(team: SuperAdminTournamentTeamRowDto): TeamRowView {
  return {
    id: team.id,
    name: teamDisplayName(team),
    code: team.code,
    players: team.players,
    clubs: team.clubs.length > 0 ? team.clubs.join(' · ') : NONE,
    played: team.played,
    record: `${team.wins} – ${team.losses}`,
    points: `${team.pointsFor} / ${team.pointsAgainst}`,
  };
}

function matchesSearch(team: SuperAdminTournamentTeamRowDto, search: string): boolean {
  return [teamDisplayName(team), ...team.players, ...team.clubs].some((text) =>
    normalizeSearch(text).includes(search),
  );
}

/** "Teams" tab of the super-admin tournament page: the teams with their stats, searchable. */
@Component({
  selector: 'app-tournament-teams-tab',
  imports: [Card, InputText],
  templateUrl: './tournament-teams-tab.html',
  styleUrl: './tournament-teams-tab.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentTeamsTabComponent {
  public readonly teams = input.required<SuperAdminTournamentTeamRowDto[]>();

  public readonly search = signal('');

  public readonly rows = computed<TeamRowView[]>(() => {
    const search = normalizeSearch(this.search());
    const teams = search
      ? this.teams().filter((team) => matchesSearch(team, search))
      : this.teams();
    return teams.map(toView);
  });

  public readonly emptyLabel = computed(() =>
    this.teams().length === 0
      ? 'Aucune équipe inscrite pour le moment.'
      : 'Aucune équipe ne correspond à cette recherche.',
  );
}
