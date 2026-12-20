import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface StepperItem {
  id: string;
  /** Read by screen readers and shown as a tooltip: the number says the rest. */
  label: string;
  current: boolean;
  /** Not reachable yet: shown greyed, and it does nothing. */
  disabled?: boolean;
}

/** A line of numbered steps: the current one is filled, the others bring the user back to them. */
@Component({
  selector: 'app-stepper',
  templateUrl: './stepper.html',
  styleUrl: './stepper.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Stepper {
  public readonly items = input.required<StepperItem[]>();
  public readonly label = input<string>('Étapes');

  public readonly itemSelected = output<string>();
}
