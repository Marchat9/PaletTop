import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Nullable } from 'src/app/models/nullable.model';
import { InlineNotice, InlineNoticeTone } from '../inline-notice/inline-notice';

export type GuidedStepTone = 'current' | 'done';

/**
 * The « Prochaine étape » card of the admin pages: where the admin stands, one big action, then
 * the other possible actions. It only lays things out: the content is projected.
 *
 * - `[main]`: the one big button;
 * - `[others]`: the secondary buttons, under « Autres choses possibles » (the block is only drawn
 *   when `hasOthers` is true: Angular cannot tell whether a slot received content);
 * - `[footer]`: what closes the card (a separated action, a reassurance block).
 */
@Component({
  selector: 'app-guided-step',
  imports: [InlineNotice],
  templateUrl: './guided-step.html',
  styleUrl: './guided-step.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuidedStep {
  /** Where the admin stands, ex. « Étape 2 sur 4 — Jouer les rounds ». */
  public readonly step = input.required<string>();
  public readonly title = input.required<string>();
  public readonly say = input.required<string>();
  public readonly tone = input<GuidedStepTone>('current');
  /** Why something is blocked or what is going on, written under the main action. */
  public readonly why = input<Nullable<string>>(null);
  /** `alert` when the block calls for an action from the admin, not just for waiting. */
  public readonly whyTone = input<InlineNoticeTone>('info');
  /** False when no `[others]` content is projected: the « Autres choses possibles » block goes. */
  public readonly hasOthers = input<boolean>(true);
  /** A sentence under the other actions (ex. what the PDF contain). */
  public readonly othersNote = input<Nullable<string>>(null);
}
