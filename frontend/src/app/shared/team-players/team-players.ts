import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Above this, a stacked list ends with the number of players left out. */
const MAX_STACKED = 4;

/**
 * The players of a team, under its name. Renders nothing without players, so a screen can always
 * declare it. Not stacked, the names run on `--team-players-lines` lines (2 by default).
 */
@Component({
  selector: 'app-team-players',
  templateUrl: './team-players.html',
  styleUrl: './team-players.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamPlayers {
  public readonly players = input<string[] | undefined>(undefined);
  /** One player per line. */
  public readonly stacked = input(false);

  protected readonly names = computed(() => this.players() ?? []);
  protected readonly label = computed(() => this.names().join(' · '));
  protected readonly lines = computed(() => {
    const names = this.names();
    if (names.length <= MAX_STACKED) {
      return names;
    }
    const shown = names.slice(0, MAX_STACKED - 1);
    return [...shown, `+ ${names.length - shown.length} autres`];
  });
}
