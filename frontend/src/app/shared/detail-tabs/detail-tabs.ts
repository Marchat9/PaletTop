import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Button } from 'src/app/shared/button/button';

/** One tab of a detail page (« Vue d'ensemble », « Équipes (32) »…). */
export interface DetailTab {
  id: string;
  label: string;
}

/** A tab with whether it is the open one, for the template. */
interface DetailTabView extends DetailTab {
  active: boolean;
}

/** Tab bar of a detail page: the page owns the open tab (usually a query param). */
@Component({
  selector: 'app-detail-tabs',
  imports: [Button],
  templateUrl: './detail-tabs.html',
  styleUrl: './detail-tabs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailTabsComponent {
  public readonly tabs = input.required<DetailTab[]>();
  public readonly activeTab = input.required<string>();
  /** On a small screen the tabs share the whole width instead of keeping their own. */
  public readonly fillOnSmall = input<boolean>(false);
  /** The tabs that are not open are shown in a softer colour. */
  public readonly muteInactive = input<boolean>(false);

  public readonly tabChange = output<string>();

  public readonly tabViews = computed<DetailTabView[]>(() =>
    this.tabs().map((tab) => ({ ...tab, active: tab.id === this.activeTab() })),
  );

  public onSelect(tab: DetailTabView): void {
    if (!tab.active) {
      this.tabChange.emit(tab.id);
    }
  }
}
