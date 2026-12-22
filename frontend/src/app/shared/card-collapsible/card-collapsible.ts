import { ChangeDetectionStrategy, Component, OnInit, input, signal } from '@angular/core';
import { Icon } from '../icon/icon';

/** Time the content takes to unfold (220 ms in the style), with a little margin. */
export const CARD_EXPAND_MS = 250;

@Component({
  selector: 'app-card-collapsible',
  standalone: true,
  imports: [Icon],
  templateUrl: './card-collapsible.html',
  styleUrl: './card-collapsible.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardCollapsible implements OnInit {
  readonly defaultExpanded = input(true, { alias: 'isExpanded' });
  readonly canCollapse = input(true);
  readonly allowOverflow = input(false);
  readonly isExpanded = signal(true);

  ngOnInit(): void {
    this.isExpanded.set(this.defaultExpanded());
  }

  expand(): void {
    this.isExpanded.set(true);
  }

  toggleExpanded(): void {
    this.isExpanded.update((value) => !value);
  }
}
