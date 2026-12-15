import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TeamIdentityView } from 'src/app/models/leaderboard.model';
import { TeamNumberBadge } from '../team-number-badge/team-number-badge';
import { TeamPlayers } from '../team-players/team-players';

/** The winner of a finished tournament, or the best player of a closed session. */
@Component({
  selector: 'app-spectator-winner',
  imports: [TeamNumberBadge, TeamPlayers],
  templateUrl: './spectator-winner.html',
  styleUrl: './spectator-winner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpectatorWinner {
  /** « Vainqueur », « Meilleur joueur de la séance ». */
  public readonly label = input.required<string>();
  /** The winner, or those tied: each shown as the tournament displays its teams. */
  public readonly winners = input.required<TeamIdentityView[]>();
  public readonly summary = input<string>('');
}
