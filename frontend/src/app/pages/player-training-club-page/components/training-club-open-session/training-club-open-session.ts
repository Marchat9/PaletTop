import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TrainingClubViewSessionDto } from 'src/app/store/training/training.models';
import { Button } from 'src/app/shared/button/button';
import { StatusPill } from 'src/app/shared/status-pill/status-pill';
import { trainingSessionLabel } from 'src/app/utils/training-session-label.util';

/** An open session of the club, with the ways to join it or to follow it. */
@Component({
  selector: 'app-training-club-open-session',
  imports: [Button, StatusPill],
  templateUrl: './training-club-open-session.html',
  styleUrl: './training-club-open-session.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingClubOpenSession {
  public readonly session = input.required<TrainingClubViewSessionDto>();

  public readonly joined = output<TrainingClubViewSessionDto>();
  public readonly watched = output<TrainingClubViewSessionDto>();

  public readonly label = computed(() => trainingSessionLabel(this.session()));
  public readonly participants = computed(() => {
    const count = this.session().participantsCount;
    return `${count} ${count > 1 ? 'joueurs inscrits' : 'joueur inscrit'}`;
  });
}
