import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  LOCALE_ID,
} from '@angular/core';
import { formatDate } from '@angular/common';
import { isSessionFinished } from 'src/app/store/training/training.models';
import { Nullable } from 'src/app/models/nullable.model';
import { AdminPageHeader } from 'src/app/shared/admin-page-header/admin-page-header';
import {
  AdminHeaderInfo,
  AdminHeaderStatus,
} from 'src/app/shared/admin-page-header/admin-page-header.model';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { RulePill, RulePills } from 'src/app/shared/rule-pills/rule-pills';
import { TrainingSessionAdminDto } from 'src/app/store/training/training.models';
import {
  TRAINING_SESSION_STATUS_LABELS,
  TRAINING_SESSION_STATUS_TONES,
} from 'src/app/utils/training-session-status.util';

@Component({
  selector: 'app-session-header',
  imports: [AdminPageHeader, InlineNotice, RulePills],
  templateUrl: './session-header.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionHeader {
  public readonly session = input<Nullable<TrainingSessionAdminDto>>(null);
  protected readonly finished = computed(() => {
    const status = this.session()?.status;
    return !!status && isSessionFinished(status);
  });
  /** Key information of the session (present players, round…), computed by the page. */
  public readonly infos = input<AdminHeaderInfo[]>([]);

  private readonly locale = inject(LOCALE_ID);

  private readonly dayLabel = computed(() => {
    const session = this.session();
    return session ? formatDate(session.date, 'EEEE d MMMM y', this.locale) : null;
  });

  /** A named session is titled by its name; its date then moves up next to the eyebrow. */
  protected readonly title = computed(() => this.session()?.name ?? this.dayLabel());
  protected readonly eyebrow = computed(() =>
    this.session()?.name && this.dayLabel()
      ? `Séance d'entraînement · ${this.dayLabel()}`
      : "Séance d'entraînement",
  );

  protected readonly statuses = computed<AdminHeaderStatus[]>(() => {
    const status = this.session()?.status;
    if (!status) {
      return [];
    }
    return [
      {
        label: TRAINING_SESSION_STATUS_LABELS[status],
        tone: TRAINING_SESSION_STATUS_TONES[status],
      },
    ];
  });

  /** The matchmaking settings, frozen at creation, summed up in one row of pills. */
  protected readonly rules = computed<RulePill[]>(() => {
    const session = this.session();
    if (!session) {
      return [];
    }

    const fallbackSizes = session.allowedTeamSizes.filter(
      (size) => size !== session.playersPerTeam,
    );

    const rules: RulePill[] = [
      { icon: 'group', label: `${session.playersPerTeam} joueurs / équipe` },
      { icon: 'flag', label: `${session.pointsPerGame} points` },
      { icon: 'table_restaurant', label: `${session.plateCount} plaques` },
    ];

    if (fallbackSizes.length > 0) {
      rules.push({ icon: 'group_add', label: `Repli : ${fallbackSizes.join(' ou ')}` });
    }
    rules.push(
      session.preferTargetTeamSize
        ? { icon: 'airline_seat_recline_normal', label: 'Nombre de joueurs par équipe strict' }
        : { icon: 'groups', label: 'Le plus de monde joue' },
    );
    if (session.teamComposition === 'LEARNING') {
      rules.push({ icon: 'school', label: 'Équipes par niveau' });
    }
    if (session.avoidSamePartnerConsecutive) {
      rules.push({ icon: 'shuffle', label: 'Éviter le même partenaire' });
    }
    if (session.avoidSameOpponentConsecutive) {
      rules.push({ icon: 'shuffle', label: 'Éviter le même adversaire' });
    }

    return rules;
  });
}
