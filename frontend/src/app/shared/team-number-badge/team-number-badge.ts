import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The number of a team in a square rounded badge, next to its players. Meant to be shown only when
 * the tournament displays its teams by number.
 */
@Component({
  selector: 'app-team-number-badge',
  templateUrl: './team-number-badge.html',
  styleUrl: './team-number-badge.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamNumberBadge {
  public readonly number = input.required<number>();
}
