import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** `warning` for something that looks stuck. */
export type ProgressBarTone = 'primary' | 'neutral' | 'warning';

/** A thin bar filled from 0 to 1 (`ratio` outside that range is clamped). */
@Component({
  selector: 'app-progress-bar',
  imports: [],
  templateUrl: './progress-bar.html',
  styleUrl: './progress-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressBar {
  public readonly ratio = input.required<number>();
  public readonly tone = input<ProgressBarTone>('primary');
  /** Read by screen readers (« Avancement de la partie »). */
  public readonly label = input<string>('Avancement');

  protected readonly percent = computed(() =>
    Math.round(Math.min(1, Math.max(0, this.ratio() || 0)) * 100),
  );
  protected readonly width = computed(() => `${this.percent()}%`);
}
