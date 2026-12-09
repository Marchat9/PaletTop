import { DEFAULT_TEAM_DISPLAY, TeamDisplayMode } from 'src/app/models/team-display.model';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '@environment';
import { Nullable } from 'src/app/models/nullable.model';
import { BracketPanelState, PlanSimulationState } from 'src/app/models/tournament-plan.model';
import {
  DEFAULT_RECOMMENDED_OPTIONS,
  DEFAULT_SCORE_CALCULATIONS_BY_MODE,
  RecommendedOptions,
  ScoreCalculationsByMode,
} from 'src/app/models/app-setting.model';
import {
  ChampionShipTournamentConfig,
  CompetitionMode,
  ScoreCalculation,
  StructuredTournamentConfig,
  UpDownTournamentConfig,
} from 'src/app/models/tournament-configuration-detail.model';
import { InputCardRadioOption } from '../input-card-radio/input-card-radio';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { CODE_PATTERN } from 'src/app/utils/code-format.util';
import {
  TournamentConfigurationField,
  TournamentConfigurationForm,
} from './tournament-configuration-form.model';
import { scoreCalculationOptions } from './tournament-create.data';
import {
  applyCompetitionModeSideEffects,
  offeredScoreCalculations,
  awayClubValidators,
  getInvalidFieldNames,
  homeClubValidators,
  syncLastRoundByRankingAvailability,
  withRecommended,
} from './tournament-configuration.utils';
import { TournamentModeParameter } from './tournament-mode-parameter/tournament-mode-parameter';
import { TournamentParameters } from './tournament-parameters/tournament-parameters';
import { TournamentRules } from './tournament-rules/tournament-rules';

export const FIELD_LABELS: Record<string, string> = {
  'parameters.name': 'Nom du tournoi',
  'parameters.code': 'Code Unique',
  'parameters.adminPassword': 'Mot de passe administrateur',
  'parameters.date': "Date de l'événement",
  'rules.maxTeamCapacity': "Nombre d'équipes cible",
  'rules.pointsPerGame': 'Points par partie',
  'modeParameter.competitionMode': 'Mode de compétition',
  'modeParameter.scoreCalculation': 'Calcul des scores',
  'modeParameter.structuredMode.numberOfQualifyingRounds': 'Nombre de parties qualificatives',
  'modeParameter.structuredMode.finalPointsPerGame': 'Points des finales',
  'modeParameter.championshipMode.homeTeam': 'Équipe à domicile',
  'modeParameter.championshipMode.awayTeam': "Équipe à l'extérieur",
};

@Component({
  selector: 'app-tournament-configuration',
  imports: [ReactiveFormsModule, TournamentParameters, TournamentRules, TournamentModeParameter],
  templateUrl: './tournament-configuration.html',
  styleUrl: './tournament-configuration.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TournamentConfiguration implements OnInit {
  public readonly tournament = input<Nullable<TournamentDto>>(null);
  public readonly columns = input<number>(1);
  public readonly readonlyFields = input<TournamentConfigurationField[]>([]);
  public readonly hiddenFields = input<TournamentConfigurationField[]>([]);
  /** Score calculations offered per competition mode (app setting, read by the page). */
  public readonly scoreCalculationsByMode = input<ScoreCalculationsByMode>(
    DEFAULT_SCORE_CALCULATIONS_BY_MODE,
  );
  /** Options badged « Recommandé » (app setting, read by the page). */
  public readonly recommendedOptions = input<RecommendedOptions>(DEFAULT_RECOMMENDED_OPTIONS);
  /** Preview of the structured brackets (the page runs the requests); no panel when null. */
  public readonly planState = input<Nullable<BracketPanelState>>(null);

  /** Simulation of other team counts for the structured mode; no simulation when null. */
  public readonly simulation = input<Nullable<PlanSimulationState>>(null);

  public readonly formReady = output<TournamentConfigurationForm>({ alias: 'form' });
  public readonly invalidFields = output<string[] | null>();
  public readonly simulationTeamCountChange = output<number>();
  public readonly simulationSheetRequested = output<number>();
  public form!: TournamentConfigurationForm;

  private readonly teamCapacity = environment.tournamentConfiguration.maxTeamCapacity;
  private readonly qualifyingRounds = environment.tournamentConfiguration.numberOfQualifyingRounds;
  private readonly finalPoints = environment.tournamentConfiguration.finalPointsPerGame;

  private readonly selectedCompetitionMode = signal<CompetitionMode>('standard');
  /** Calculation stored on the edited tournament: kept selectable even if no longer offered. */
  private readonly storedScoreCalculation = signal<ScoreCalculation | null>(null);

  public readonly scoreCalculationOptions = computed<InputCardRadioOption<ScoreCalculation>[]>(() =>
    withRecommended(
      offeredScoreCalculations(
        this.scoreCalculationsByMode(),
        this.selectedCompetitionMode(),
        this.storedScoreCalculation(),
      ).flatMap((value) => scoreCalculationOptions.filter((option) => option.value === value)),
      this.recommendedOptions().scoreCalculation,
    ),
  );

  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const tournament = this.tournament();

    const structuredConfig: StructuredTournamentConfig =
      (tournament?.configuration.competitionConfiguration as StructuredTournamentConfig) ?? {};
    const upDownConfig: UpDownTournamentConfig =
      (tournament?.configuration.competitionConfiguration as UpDownTournamentConfig) ?? {};
    const championShipConfig: ChampionShipTournamentConfig =
      (tournament?.configuration.competitionConfiguration as ChampionShipTournamentConfig) ?? {};

    const initialCompetitionMode = tournament?.configuration.competitionMode ?? 'standard';
    this.selectedCompetitionMode.set(initialCompetitionMode);
    this.storedScoreCalculation.set(tournament?.configuration.scoreCalculation ?? null);
    const initialScoreCalculation =
      tournament?.configuration.scoreCalculation ??
      this.scoreCalculationsByMode()[initialCompetitionMode]?.[0] ??
      'victory_goal_average';

    this.form = new FormGroup({
      parameters: new FormGroup({
        name: new FormControl(tournament?.name ?? '', {
          nonNullable: true,
          validators: [Validators.required],
        }),
        code: new FormControl(tournament?.code ?? '', {
          nonNullable: true,
          validators: [Validators.required, Validators.pattern(CODE_PATTERN)],
        }),
        adminPassword: new FormControl('', {
          nonNullable: true,
          validators: this.hiddenFields().includes('adminPassword') ? [] : [Validators.required],
        }),
        date: new FormControl<Date | null>(tournament?.date ?? new Date(), {
          nonNullable: true,
          validators: [Validators.required, Validators.nullValidator],
        }),
        description: new FormControl(tournament?.description ?? '', { nonNullable: false }),
      }),

      rules: new FormGroup({
        maxTeamCapacity: new FormControl(
          tournament?.configuration?.maxTeamCapacity ??
            (initialCompetitionMode === 'standard'
              ? this.teamCapacity.defaultStructured
              : this.teamCapacity.max),
          {
            nonNullable: true,
            validators: [Validators.required, Validators.min(2)],
          },
        ),
        pointsPerGame: new FormControl(tournament?.configuration?.pointsPerGame ?? 13, {
          nonNullable: true,
          validators: [Validators.required, Validators.min(1)],
        }),
        rematch: new FormControl(tournament?.configuration?.rematch ?? false, {
          nonNullable: true,
        }),
        matchAgainstFullSameClub: new FormControl(
          tournament?.configuration?.matchAgainstFullSameClub ?? false,
          {
            nonNullable: true,
          },
        ),
        matchAgainstPartialSameClub: new FormControl(
          tournament?.configuration?.matchAgainstPartialSameClub ?? false,
          {
            nonNullable: true,
          },
        ),
        teamDisplay: new FormControl<TeamDisplayMode>(
          tournament?.configuration?.teamDisplay ?? DEFAULT_TEAM_DISPLAY,
          { nonNullable: true },
        ),
      }),

      modeParameter: new FormGroup({
        competitionMode: new FormControl(initialCompetitionMode, {
          nonNullable: true,
          validators: [Validators.required],
        }),
        scoreCalculation: new FormControl(initialScoreCalculation, {
          nonNullable: true,
          validators: [Validators.required],
        }),
        structuredMode: new FormGroup({
          numberOfQualifyingRounds: new FormControl(
            structuredConfig.numberOfQualifyingRounds ?? this.qualifyingRounds.default,
            {
              nonNullable: true,
              validators: [
                Validators.required,
                Validators.min(this.qualifyingRounds.min),
                Validators.max(this.qualifyingRounds.max),
              ],
            },
          ),
          consolationCount: new FormControl(structuredConfig.consolationCount ?? 1, {
            nonNullable: true,
            validators: [Validators.required, Validators.min(0)],
          }),
          hasChallenges: new FormControl(structuredConfig.hasChallenges ?? false, {
            nonNullable: true,
          }),
          hasThirdPlaceMatch: new FormControl(structuredConfig.hasThirdPlaceMatch ?? false, {
            nonNullable: true,
          }),
          eliminationSeeding: new FormControl(structuredConfig.eliminationSeeding ?? 'pyramidal', {
            nonNullable: true,
          }),
          finalPointsPerGame: new FormControl(
            structuredConfig.finalPointsPerGame ?? this.finalPoints.default,
            {
              nonNullable: true,
              validators: [
                Validators.required,
                Validators.min(this.finalPoints.min),
                Validators.max(this.finalPoints.max),
              ],
            },
          ),
        }),
        upDownMode: new FormGroup({
          numberOfRound: new FormControl(upDownConfig.numberOfRound ?? undefined, {
            nonNullable: true,
          }),
          lastRoundByRanking: new FormControl(upDownConfig.lastRoundByRanking ?? false, {
            nonNullable: true,
          }),
          pairingMode: new FormControl(upDownConfig.pairingMode ?? 'dutch', {
            nonNullable: true,
          }),
        }),
        championshipMode: new FormGroup({
          // Required only while championship is the active mode — otherwise these two
          // empty-by-default controls would make the whole form permanently invalid.
          // (Subsequent mode changes are handled by applyCompetitionModeSideEffects below.)
          homeTeam: new FormControl(championShipConfig.homeClub ?? undefined, {
            nonNullable: true,
            validators: homeClubValidators(initialCompetitionMode),
          }),
          awayTeam: new FormControl(championShipConfig.awayClub ?? undefined, {
            nonNullable: true,
            validators: awayClubValidators(initialCompetitionMode),
          }),
        }),
      }),
    });

    // The away club is compared to the home club: re-check it when the home club changes, before
    // the form reports its invalid fields.
    const championshipControls =
      this.form.controls.modeParameter.controls.championshipMode.controls;
    championshipControls.homeTeam.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => championshipControls.awayTeam.updateValueAndValidity({ emitEvent: false }));

    // Signals
    const formValues = toSignal(this.form.valueChanges, { injector: this.injector });
    const competitionMode = toSignal(
      this.form.controls.modeParameter.controls.competitionMode.valueChanges,
      { injector: this.injector },
    );

    // effect to agregate fields in error state
    effect(
      () => {
        formValues();
        const fields = getInvalidFieldNames(this.form);
        this.invalidFields.emit(fields.length ? fields : null);
      },
      { injector: this.injector },
    );

    // effect to grey out (and uncheck) the ranking-based last round while fewer than 2 rounds are configured
    effect(
      () => {
        formValues();
        syncLastRoundByRankingAvailability(this.form);
      },
      { injector: this.injector },
    );

    // effect to change maxTeamCapacity and the championship fields' requiredness on
    // competitionMode changes (the initial value is handled above, at form construction)
    effect(
      () => {
        const mode = competitionMode();
        if (mode === undefined) {
          return;
        }

        applyCompetitionModeSideEffects(this.form, mode, this.teamCapacity);
        this.selectedCompetitionMode.set(mode);
      },
      { injector: this.injector },
    );

    // effect to keep the score calculation among the offered ones: on a mode change, or when the
    // settings arrive after the form was built, an unavailable value moves to the first offered
    effect(
      () => {
        const offered = this.scoreCalculationOptions().map((option) => option.value);
        const control = this.form.controls.modeParameter.controls.scoreCalculation;
        if (offered.length && !offered.includes(control.value)) {
          control.setValue(offered[0]);
        }
      },
      { injector: this.injector },
    );

    this.formReady.emit(this.form);
  }
}
