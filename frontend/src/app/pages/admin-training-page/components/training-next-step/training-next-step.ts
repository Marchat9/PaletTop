import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { Button } from 'src/app/shared/button/button';
import { GuidedStep } from 'src/app/shared/guided-step/guided-step';
import { Icon } from 'src/app/shared/icon/icon';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { TrainingMemberDto } from 'src/app/store/training/training.models';
import { TrainingGuidedStep } from 'src/app/utils/training-guided-step.util';

/**
 * The « Prochaine étape » card of the training group admin: one big action for the current step
 * (members, who I am, first session, play it, done) and the other possible actions underneath.
 * It only shows what the page gives it and emits what the admin asks for.
 */
@Component({
  selector: 'app-training-next-step',
  imports: [Button, Icon, InlineNotice, GuidedStep],
  templateUrl: './training-next-step.html',
  styleUrl: './training-next-step.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingNextStep {
  public readonly step = input<Nullable<TrainingGuidedStep>>(null);
  public readonly members = input<TrainingMemberDto[]>([]);
  /** Label of the open session, ex. « Vendredi 18/12/2026 · 8 participants ». */
  public readonly openSessionLabel = input<Nullable<string>>(null);

  /** Scroll to the members card and put the cursor in its field. */
  public readonly goToRoster = output<void>();
  public readonly setAdminMember = output<string>();
  public readonly skipAdminStep = output<void>();
  /** Change who the admin is in the list. */
  public readonly editAdmin = output<void>();
  public readonly closeSession = output<void>();
  public readonly createSession = output<void>();
  public readonly openSession = output<void>();
  public readonly showClubRanking = output<void>();
  public readonly manageSeasons = output<void>();
  public readonly hideGuide = output<void>();

  protected readonly pickedMemberId = signal<Nullable<string>>(null);
  protected readonly pickedMember = computed(
    () => this.members().find((member) => member.id === this.pickedMemberId()) ?? null,
  );
  protected readonly meLabel = computed(() => {
    const member = this.pickedMember();
    return member ? `C'est moi : ${member.name}` : "C'est moi";
  });
  protected readonly meWhy = computed(() =>
    this.pickedMember() ? null : 'Choisissez votre nom dans la liste ci-dessus.',
  );

  protected pick(memberId: string): void {
    this.pickedMemberId.set(memberId);
  }

  protected confirmMe(): void {
    const memberId = this.pickedMemberId();
    if (memberId) {
      this.setAdminMember.emit(memberId);
    }
  }
}
