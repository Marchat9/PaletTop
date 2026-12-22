import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Avatar } from 'src/app/shared/avatar/avatar';
import { CardCollapsible } from 'src/app/shared/card-collapsible/card-collapsible';
import { Icon } from 'src/app/shared/icon/icon';
import { StaggerDirective } from 'src/app/shared/stagger/stagger.directive';
import { TrainingParticipantAdminDto } from 'src/app/store/training/training.models';

@Component({
  selector: 'app-session-participants',
  imports: [CardCollapsible, Icon, StaggerDirective, Avatar],
  templateUrl: './session-participants.html',
  styleUrl: './session-participants.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionParticipants {
  public readonly participants = input<TrainingParticipantAdminDto[]>([]);
  public readonly newParticipantId = input<string | null>(null);
  /** Closed or cancelled session: nobody signs in or registers any more. */
  public readonly finished = input<boolean>(false);

  protected readonly present = computed(() =>
    this.participants().filter((participant) => participant.status === 'PRESENT'),
  );
  protected readonly left = computed(() =>
    this.participants().filter((participant) => participant.status === 'LEFT'),
  );
  /** « 8 présents · 2 partis »: one string, so that no space slips before the parenthesis. */
  protected readonly countLabel = computed(() => {
    const present = this.present().length;
    const left = this.left().length;
    const presentLabel = `${present} ${present > 1 ? 'présents' : 'présent'}`;
    return left > 0 ? `${presentLabel} · ${left} ${left > 1 ? 'partis' : 'parti'}` : presentLabel;
  });
  protected readonly staggerKey = computed(() => this.present().length);
}
