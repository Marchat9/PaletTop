import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from 'src/app/shared/button/button';
import { Icon } from 'src/app/shared/icon/icon';
import { InlineNotice } from 'src/app/shared/inline-notice/inline-notice';
import { InputText } from 'src/app/shared/input-text/input-text';

export interface SuperAdminSessionCancelData {
  sessionCode: string;
}

/** Asks for the session code to be typed again (spaces ignored: a code has none); closes with the code typed. */
@Component({
  selector: 'app-super-admin-session-cancel-popup',
  imports: [Button, Icon, InlineNotice, InputText],
  templateUrl: './super-admin-session-cancel-popup.html',
  styleUrl: './super-admin-session-cancel-popup.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SuperAdminSessionCancelPopupComponent {
  private readonly dialogRef = inject<DialogRef<string>>(DialogRef);
  public readonly data = inject<SuperAdminSessionCancelData>(DIALOG_DATA);

  public readonly typedCode = signal('');
  private readonly normalizedCode = computed(() =>
    this.typedCode().replace(/\s+/g, '').toUpperCase(),
  );
  public readonly canConfirm = computed(() => this.normalizedCode() === this.data.sessionCode);

  onCodeChange(value: string): void {
    this.typedCode.set(value);
  }

  onCancel(): void {
    this.dialogRef.close();
  }

  onConfirm(): void {
    if (!this.canConfirm()) return;
    this.dialogRef.close(this.normalizedCode());
  }
}
