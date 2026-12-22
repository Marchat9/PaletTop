import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { CardCollapsible } from 'src/app/shared/card-collapsible/card-collapsible';
import { Icon } from 'src/app/shared/icon/icon';
import { InputText } from 'src/app/shared/input-text/input-text';
import { StaggerDirective } from 'src/app/shared/stagger/stagger.directive';
import { Nullable } from 'src/app/models/nullable.model';
import { TrainingMemberDto } from 'src/app/store/training/training.models';

@Component({
  selector: 'app-training-roster-card',
  imports: [CardCollapsible, Button, Icon, InputText, StaggerDirective],
  templateUrl: './training-roster-card.html',
  styleUrl: './training-roster-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrainingRosterCard {
  public readonly members = input<TrainingMemberDto[]>([]);
  /** Member who runs the group and also plays: their chip says so. */
  public readonly adminMemberId = input<Nullable<string>>(null);
  public readonly addLoading = input<boolean>(false);
  /** The guide just sent the admin here: the add field blinks to show where to type. */
  public readonly attention = input<boolean>(false);
  /** The guide sent the admin to the list to pick who they are: the chips blink. */

  public readonly addMember = output<string>();
  public readonly memberSelected = output<TrainingMemberDto>();

  /** Emptied once the member has joined the list: a refused name stays, to be corrected. */
  protected readonly newMemberName = linkedSignal<number, string>({
    source: () => this.members().length,
    computation: (count, previous) =>
      previous && count > previous.source ? '' : (previous?.value ?? ''),
  });
  protected readonly canAdd = computed(() => this.newMemberName().trim().length > 0);
  protected readonly staggerKey = computed(() => this.members().length);

  protected onNameChange(value: string): void {
    this.newMemberName.set(value);
  }

  protected onAdd(): void {
    if (!this.canAdd() || this.addLoading()) {
      return;
    }
    this.addMember.emit(this.newMemberName().trim());
  }
}
