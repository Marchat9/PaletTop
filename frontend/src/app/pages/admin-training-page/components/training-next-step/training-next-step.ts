import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { Button } from 'src/app/shared/button/button';
import { GuidedStep } from 'src/app/shared/guided-step/guided-step';
import { Icon } from 'src/app/shared/icon/icon';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { Stepper, StepperItem } from 'src/app/shared/stepper/stepper';
import { TrainingMemberDto } from 'src/app/store/training/training.models';
import {
  isTrainingStepReachable,
  TRAINING_GUIDED_STEPS,
  TrainingGuidedStep,
} from 'src/app/utils/training-guided-step.util';

const STEP_LABELS: Record<TrainingGuidedStep, string> = {
  members: 'Membres',
  me: 'Vous',
  session: 'Séance',
  play: 'Jouer',
  done: 'Prêt',
};

/**
 * The « Prochaine étape » card of the training group admin: one big action for the current step
 * (members, who I am, first session, play it, done) and the other possible actions underneath.
 * It only shows what the page gives it and emits what the admin asks for.
 */
@Component({
  selector: 'app-training-next-step',
  imports: [NgTemplateOutlet, Stepper, Button, Icon, InlineNotice, GuidedStep],
  templateUrl: './training-next-step.html',
  styleUrl: './training-next-step.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingNextStep {
  /** The step on screen: the one the admin is at, or one they went back to. */
  public readonly step = input<Nullable<TrainingGuidedStep>>(null);
  /** The step the club has really reached; the later ones are only reachable from there. */
  public readonly currentStep = input<Nullable<TrainingGuidedStep>>(null);
  /** Member the admin said they are, if any. */
  public readonly adminMemberId = input<Nullable<string>>(null);
  public readonly members = input<TrainingMemberDto[]>([]);
  /** Label of the open session, ex. « Vendredi 18/12/2026 · 8 participants ». */
  public readonly openSessionLabel = input<Nullable<string>>(null);

  /** Scroll to the members card and put the cursor in its field. */
  public readonly goToRoster = output<void>();
  public readonly setAdminMember = output<string>();
  public readonly skipAdminStep = output<void>();
  public readonly closeSession = output<void>();
  public readonly createSession = output<void>();
  public readonly openSession = output<void>();
  public readonly showClubRanking = output<void>();
  public readonly manageSeasons = output<void>();
  public readonly hideGuide = output<void>();
  /** Go to another step of the guide, forward or back. */
  public readonly selectStep = output<TrainingGuidedStep>();

  protected readonly pickedMemberId = signal<Nullable<string>>(null);
  protected readonly pickedMember = computed(() => {
    const memberId = this.pickedMemberId() ?? this.adminMemberId();
    return this.members().find((member) => member.id === memberId) ?? null;
  });
  protected readonly steps = computed<StepperItem[]>(() => {
    const current = this.currentStep() ?? this.step() ?? 'members';
    return TRAINING_GUIDED_STEPS.map((step) => ({
      id: step,
      label: STEP_LABELS[step],
      current: step === this.step(),
      disabled: !isTrainingStepReachable(step, current, this.members().length),
    }));
  });
  protected readonly hasMembers = computed(() => this.members().length > 0);
  protected readonly membersWhy = computed(() =>
    this.hasMembers()
      ? null
      : "Aucun membre pour l'instant. Le champ pour les ajouter est dans la carte « Membres du club », en bas de cette page.",
  );
  protected readonly meLabel = computed(() => {
    const member = this.pickedMember();
    return member ? `C'est moi : ${member.name}` : "C'est moi";
  });
  protected readonly meWhy = computed(() =>
    this.pickedMember() ? null : 'Choisissez votre nom dans la liste ci-dessus.',
  );

  protected goToStep(id: string): void {
    this.selectStep.emit(id as TrainingGuidedStep);
  }

  protected pick(memberId: string): void {
    this.pickedMemberId.set(memberId);
  }

  protected confirmMe(): void {
    const memberId = this.pickedMember()?.id;
    if (memberId) {
      this.setAdminMember.emit(memberId);
    }
  }
}
