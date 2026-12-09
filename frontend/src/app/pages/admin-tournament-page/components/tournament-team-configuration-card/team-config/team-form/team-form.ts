import { DEFAULT_TEAM_DISPLAY, showsTeamName } from 'src/app/models/team-display.model';
import { isTeamNameTaken, TEAM_NAME_TAKEN } from '../../../../../../utils/team-name.util';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { TeamConfigEvent, TeamConfigEventType } from 'src/app/models/team-config.model';
import { ChampionShipTournamentConfig } from 'src/app/models/tournament-configuration-detail.model';
import { Button } from 'src/app/shared/button/button';
import { InputAutocomplete } from 'src/app/shared/input-autocomplete/input-autocomplete';
import { InputSelect } from 'src/app/shared/input-select/input-select';
import { InputText } from 'src/app/shared/input-text/input-text';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { getPlayerNameError, getTeamClubError } from './team-form.validation';
import {
  generateDefaultPlayerRow,
  type TeamEditFormValue,
  type TeamPlayerFormValue,
} from '../team-config.utils';

@Component({
  selector: 'app-team-form',
  imports: [Button, InputText, InputSelect, InputAutocomplete],
  templateUrl: './team-form.html',
  styleUrl: './team-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamForm {
  // Desktop can mount two instances at once (creation column + an in-place row edit), so
  // field ids get a per-instance prefix to stay unique across both.
  private static instanceCount = 0;
  public readonly formId = `team-form-${TeamForm.instanceCount++}`;

  public readonly tournament = input<Nullable<TournamentDto>>(null);
  public readonly editingTeam = input<Nullable<TeamEditFormValue>>();

  public readonly clubSuggestions = input<string[]>([]);

  public readonly submitted = output<TeamConfigEvent>();
  public readonly cancelled = output<void>();
  public readonly clubSearchRequested = output<string>();

  public readonly isEditMode = computed(() => !!this.editingTeam());

  public readonly teamName = linkedSignal(() => this.editingTeam()?.name ?? '');
  public readonly teamClub = linkedSignal(() => this.editingTeam()?.club ?? '');
  public readonly teamPlayers = linkedSignal<TeamPlayerFormValue[]>(
    () => this.editingTeam()?.players ?? [generateDefaultPlayerRow()],
  );

  public readonly isChampionship = computed(
    () => this.tournament()?.configuration.competitionMode === 'championship',
  );
  /** A name is useless when the screens show the number and the players, or the players alone. */
  public readonly showsNameField = computed(
    () =>
      this.isChampionship() ||
      showsTeamName(this.tournament()?.configuration.teamDisplay ?? DEFAULT_TEAM_DISPLAY),
  );
  private readonly championshipConfig = computed(
    () =>
      (this.isChampionship()
        ? this.tournament()?.configuration.competitionConfiguration
        : {}) as ChampionShipTournamentConfig,
  );
  public readonly championshipClubs = computed(() =>
    this.isChampionship()
      ? [
          {
            label: '---- Veuillez choisir un club ----',
            value: '',
          },
          ...[this.championshipConfig().homeClub, this.championshipConfig().awayClub].map(
            (club) => ({ value: club, label: club }),
          ),
        ]
      : [],
  );

  public readonly nameError = computed<Nullable<string>>(() => {
    const editedId = this.editingTeam()?.teamId;
    const otherNames = (this.tournament()?.teams ?? [])
      .filter((team) => team.id !== editedId)
      .flatMap((team) => team.name ?? []);
    return isTeamNameTaken(this.teamName(), otherNames) ? TEAM_NAME_TAKEN : null;
  });
  public readonly canSubmit = computed(
    () =>
      !this.nameError() &&
      this.teamPlayers().every((player) => !!player.name.trim()) &&
      (!this.isChampionship() || (this.isChampionship() && !!this.teamClub())),
  );

  public readonly submitAttempted = signal(false);
  private readonly touchedPlayersState = signal<ReadonlySet<number>>(new Set());
  public readonly touchedPlayers = this.touchedPlayersState.asReadonly();
  public readonly touchedClub = signal(false);

  public readonly playerErrors = computed<Nullable<string>[]>(() =>
    this.teamPlayers().map((player, index) =>
      getPlayerNameError(
        index,
        player.name,
        this.submitAttempted() || this.touchedPlayersState().has(index),
      ),
    ),
  );
  public readonly clubError = computed<Nullable<string>>(() =>
    getTeamClubError(
      this.isChampionship(),
      this.teamClub(),
      this.submitAttempted() || this.touchedClub(),
    ),
  );
  public readonly clubErrorId = `${this.formId}-club-error`;
  public readonly nameErrorId = `${this.formId}-name-error`;

  // ======= Actions =======
  public markPlayerTouched(index: number): void {
    this.touchedPlayersState.update((touched) => new Set(touched).add(index));
  }

  public updateTeamName(value: string): void {
    this.teamName.set(value);
  }

  public updateTeamClub(value: string): void {
    this.teamClub.set(value);
    // The select has no blur output: choosing a value (or clearing it) counts as touching it.
    this.touchedClub.set(true);
  }

  public addPlayerRow(): void {
    this.teamPlayers.update((players) => [...players, generateDefaultPlayerRow()]);
  }

  public removePlayerRow(index: number): void {
    if (this.teamPlayers().length <= 1) {
      return;
    }

    this.teamPlayers.update((players) => players.filter((_, playerIndex) => playerIndex !== index));
    this.touchedPlayersState.update(
      (touched) =>
        new Set(
          [...touched]
            .filter((touchedIndex) => touchedIndex !== index)
            .map((touchedIndex) => (touchedIndex > index ? touchedIndex - 1 : touchedIndex)),
        ),
    );
  }

  public updatePlayerName(index: number, value: string): void {
    this.patchPlayer(index, { name: value });
  }

  public updatePlayerClub(index: number, value: string): void {
    this.patchPlayer(index, { club: value });
  }

  public onSubmit(): void {
    if (!this.canSubmit()) {
      this.submitAttempted.set(true);
      return;
    }

    const players = this.teamPlayers()
      .map((player) => ({ name: player.name.trim(), club: player.club.trim() || undefined }))
      .filter((player) => !!player.name);

    const editingTeam = this.editingTeam();
    if (editingTeam) {
      this.submitted.emit({
        type: TeamConfigEventType.UPDATE_TEAM,
        payload: {
          teamId: editingTeam.teamId,
          // Empty on purpose: it removes the name of the team.
          name: this.teamName().trim(),
          club: this.teamClub().trim() || undefined,
          players,
        },
      });
      return;
    }

    this.submitted.emit({
      type: TeamConfigEventType.CREATE_TEAM,
      payload: {
        name: this.teamName().trim() || undefined,
        club: this.teamClub().trim() || undefined,
        players,
      },
    });

    // reset form (the player-row count is kept)
    this.submitAttempted.set(false);
    this.touchedPlayersState.set(new Set());
    this.touchedClub.set(false);
    this.teamName.set('');
    this.teamPlayers.set(this.teamPlayers().map(() => generateDefaultPlayerRow()));
  }

  public onCancel(): void {
    this.cancelled.emit();
  }

  private patchPlayer(index: number, patch: Partial<TeamPlayerFormValue>): void {
    this.teamPlayers.update((players) =>
      players.map((player, playerIndex) => ({
        ...player,
        ...(playerIndex === index ? patch : {}),
      })),
    );
  }
}
