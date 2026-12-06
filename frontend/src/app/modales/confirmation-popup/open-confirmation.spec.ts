import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmationPopupComponent } from './confirmation-popup';
import { openConfirmation } from './open-confirmation';

function setup() {
  const closed = { subscribe: vi.fn() };
  const dialog = { open: vi.fn().mockReturnValue({ closed }) };
  const strategy = { bottom: vi.fn(), width: vi.fn() };
  strategy.bottom.mockReturnValue(strategy);
  strategy.width.mockReturnValue(strategy);
  const overlay = { position: () => ({ global: () => strategy }) };
  const open = (mobile: boolean) =>
    openConfirmation(
      dialog as unknown as Dialog,
      overlay as unknown as Overlay,
      { title: 'Titre', message: 'Message' },
      mobile,
    );
  return { dialog, strategy, open };
}

describe('openConfirmation', () => {
  it('uses popup-sheet-panel and a bottom position strategy on mobile', () => {
    const { dialog, strategy, open } = setup();

    open(true);

    const [component, config] = dialog.open.mock.calls[0];
    expect(component).toBe(ConfirmationPopupComponent);
    expect(config.panelClass).toBe('popup-sheet-panel');
    expect(config.positionStrategy).toBe(strategy);
    expect(strategy.bottom).toHaveBeenCalledWith('0');
    expect(strategy.width).toHaveBeenCalledWith('100%');
    expect(config.data.mobile).toBe(true);
  });

  it('uses dialog-panel and no position strategy on desktop', () => {
    const { dialog, open } = setup();

    open(false);

    const [, config] = dialog.open.mock.calls[0];
    expect(config.panelClass).toBe('dialog-panel');
    expect(config.positionStrategy).toBeUndefined();
    expect(config.data.mobile).toBe(false);
  });
});
