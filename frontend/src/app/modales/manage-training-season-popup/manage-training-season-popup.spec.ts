import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingSeasonDto } from 'src/app/store/training/training.models';
import { dayToLocalDate } from 'src/app/utils/paris-date.util';
import {
  ManageTrainingSeasonData,
  ManageTrainingSeasonPopup,
} from './manage-training-season-popup';

/** The data of the popup without the request state the page feeds it. */
interface ManageTrainingSeasonBase {
  automatic: boolean;
  current: TrainingSeasonDto;
  seasons: TrainingSeasonDto[];
  today: string;
  resumedSeasonName: string;
}

const automaticSeason: TrainingSeasonDto = {
  id: '2026-09-01',
  name: 'Saison 2026-2027',
  from: '2026-09-01',
  to: null,
  manual: false,
};

const automaticData: ManageTrainingSeasonBase = {
  automatic: true,
  current: automaticSeason,
  seasons: [automaticSeason],
  today: '2026-11-29',
  resumedSeasonName: 'Saison 2026-2027',
};

const manualSeason: TrainingSeasonDto = {
  id: '2026-11-15',
  name: "Saison d'hiver",
  from: '2026-11-15',
  to: null,
  manual: true,
};

const manualData: ManageTrainingSeasonBase = {
  automatic: false,
  current: manualSeason,
  seasons: [manualSeason, { ...automaticSeason, to: '2026-11-15' }],
  today: '2026-11-29',
  resumedSeasonName: 'Saison 2026-2027 (2)',
};

function render(base: ManageTrainingSeasonBase) {
  const dialogRef = { close: vi.fn() };
  const loading = signal(false);
  const error = signal<string | null>(null);
  const data: ManageTrainingSeasonData = { ...base, loading, error };
  TestBed.configureTestingModule({
    providers: [
      { provide: DialogRef, useValue: dialogRef },
      { provide: DIALOG_DATA, useValue: data },
    ],
  });
  const fixture = TestBed.createComponent(ManageTrainingSeasonPopup);
  // The page sends the request and closes the popup once it went through.
  const requested = vi.fn();
  fixture.componentInstance.seasonRequested.subscribe(requested);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const toggle = (checked: boolean) => {
    const input = element.querySelector<HTMLInputElement>('app-switch input')!;
    input.checked = checked;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const primary = () => {
    const hosts = element.querySelectorAll<HTMLElement>('.actions app-button');
    return hosts[hosts.length - 1].querySelector<HTMLElement>('.button')!;
  };
  return {
    fixture,
    popup: fixture.componentInstance,
    element,
    dialogRef,
    requested,
    loading,
    error,
    toggle,
    primary,
  };
}

describe('ManageTrainingSeasonPopup', () => {
  it('switch off shows name, start (today) and an optional end', () => {
    const { popup, element, toggle } = render(automaticData);
    expect(element.querySelector('.season-form')).toBeNull();

    toggle(false);

    expect(element.querySelector('.season-form')).not.toBeNull();
    expect(popup.name()).toBe('');
    expect(element.querySelector<HTMLInputElement>('#season-name')!.placeholder).toBe(
      'Saison 2026-2027 (2)',
    );
    expect(popup.startsOn()).toBe('2026-11-29');
    expect(popup.endsOn()).toBeNull();
    expect(element.textContent).toContain('Fin (optionnel)');
    expect(element.textContent).toContain(
      "Sans date de fin, la saison continue jusqu'à ce que vous repassiez en automatique ou " +
        'démarriez une autre saison. Avec une date de fin, les saisons automatiques reprennent ' +
        'le lendemain. Les badges déjà gagnés sont conservés.',
    );
    expect(element.textContent).toContain('Démarrer la saison');
  });

  it('refuses a future start and an end before the start', () => {
    const { popup, fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);

    popup.onStartChange(dayToLocalDate('2026-11-30'));
    fixture.detectChanges();
    expect(popup.startError()).toBe('Le début ne peut pas être dans le futur.');
    primary().click();
    expect(requested).not.toHaveBeenCalled();

    popup.onStartChange(dayToLocalDate('2026-11-20'));
    popup.onEndChange(dayToLocalDate('2026-11-19'));
    fixture.detectChanges();
    expect(popup.startError()).toBeNull();
    expect(popup.endError()).toBe('La fin ne peut pas précéder le début.');
    expect(element.textContent).toContain('La fin ne peut pas précéder le début.');
    primary().click();
    expect(requested).not.toHaveBeenCalled();
  });

  it('reads typed French dates and refuses an unreadable end instead of dropping it', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const [start, end] = Array.from(
      element.querySelectorAll<HTMLInputElement>('app-input-date input'),
    );
    const type = (input: HTMLInputElement, text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    type(start, '01/10/2026');
    type(end, '15/13/2026');

    expect(element.textContent).toContain('Date invalide : utilisez le format jj/mm/aaaa.');
    primary().click();
    expect(requested).not.toHaveBeenCalled();

    type(end, '15/10/2026');
    primary().click();
    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-10-01', endsOn: '2026-10-15', name: null },
    });
  });

  it('removing an unreadable end clears its error and lets the season start', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const end = () => element.querySelectorAll<HTMLInputElement>('app-input-date input')[1];
    const type = (input: HTMLInputElement, text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    type(end(), '20/12/2026');
    type(end(), 'n/importe');
    expect(element.textContent).toContain('Date invalide');
    element.querySelector<HTMLButtonElement>('[aria-label="Retirer la date de fin"]')!.click();
    fixture.detectChanges();

    expect(end().value).toBe('');
    expect(element.textContent).not.toContain('Date invalide');
    primary().click();
    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-11-29', endsOn: null, name: null },
    });
  });

  it('an end erased with the keyboard is not sent', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const end = element.querySelectorAll<HTMLInputElement>('app-input-date input')[1];
    const type = (text: string) => {
      end.value = text;
      end.dispatchEvent(new Event('input'));
      end.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    type('20/12/2026');
    type('');

    expect(element.textContent).not.toContain('Date invalide');
    primary().click();
    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-11-29', endsOn: null, name: null },
    });
  });

  it('an unreadable end erased with the keyboard lets the season start without an end', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const end = element.querySelectorAll<HTMLInputElement>('app-input-date input')[1];
    const type = (text: string) => {
      end.value = text;
      end.dispatchEvent(new Event('input'));
      end.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };

    type('20/12/2026');
    type('n/importe');
    expect(primary().classList).toContain('disabled');
    type('');

    primary().click();
    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-11-29', endsOn: null, name: null },
    });
  });

  it('a start erased with the keyboard is required: the season cannot start', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const start = element.querySelector<HTMLInputElement>('app-input-date input')!;
    start.value = '';
    start.dispatchEvent(new Event('input'));
    start.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(element.textContent).toContain('Date obligatoire.');
    expect(primary().classList).toContain('disabled');
    primary().click();
    expect(requested).not.toHaveBeenCalled();
  });

  it('a typed start in the future is flagged by the field and blocks the season', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const start = element.querySelector<HTMLInputElement>('app-input-date input')!;
    start.value = '30/11/2026';
    start.dispatchEvent(new Event('input'));
    start.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(element.textContent).toContain('Date trop tard : au plus tard le 29/11/2026.');
    primary().click();
    expect(requested).not.toHaveBeenCalled();
  });

  it('a typed start more than one year back is flagged by the field and blocks the season', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const start = element.querySelector<HTMLInputElement>('app-input-date input')!;
    start.value = '28/11/2025';
    start.dispatchEvent(new Event('input'));
    start.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(element.textContent).toContain('Date trop tôt : au plus tôt le 29/11/2025.');
    expect(primary().classList).toContain('disabled');
    primary().click();
    expect(requested).not.toHaveBeenCalled();
  });

  it('a typed start exactly one year back is accepted', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const start = element.querySelector<HTMLInputElement>('app-input-date input')!;
    start.value = '29/11/2025';
    start.dispatchEvent(new Event('input'));
    start.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(element.textContent).not.toContain('Date trop tôt');
    primary().click();
    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2025-11-29', endsOn: null, name: null },
    });
  });

  it('a start picked more than one year back blocks the season', () => {
    const { popup, fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);

    popup.onStartChange(dayToLocalDate('2025-11-28'));
    fixture.detectChanges();

    expect(element.textContent).toContain('Le début ne peut pas être avant le 29/11/2025.');
    primary().click();
    expect(requested).not.toHaveBeenCalled();
  });

  it('switching to automatic and back forgets an unreadable date', () => {
    const { fixture, element, requested, toggle, primary } = render(automaticData);
    toggle(false);
    const start = element.querySelector<HTMLInputElement>('app-input-date input')!;
    start.value = 'n/importe';
    start.dispatchEvent(new Event('input'));
    start.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.textContent).toContain('Date invalide');

    toggle(true);
    toggle(false);

    expect(element.textContent).not.toContain('Date invalide');
    primary().click();
    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-11-29', endsOn: null, name: null },
    });
  });

  it('returns { kind: manual, input } with endsOn null when the end is empty', () => {
    const { popup, fixture, requested, toggle, primary } = render(automaticData);
    toggle(false);

    popup.onNameChange('  Saison des pros  ');
    popup.onEndChange(dayToLocalDate('2026-12-20'));
    popup.onEndChange(null);
    fixture.detectChanges();
    primary().click();

    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-11-29', endsOn: null, name: 'Saison des pros' },
    });
  });

  it('shows the server default name as placeholder and lets the server name an empty one', () => {
    const { popup, element, requested, primary } = render(manualData);

    expect(element.querySelector<HTMLInputElement>('#season-name')!.placeholder).toBe(
      "Saison d'hiver (2)",
    );
    popup.onNameChange('   ');
    primary().click();

    expect(requested).toHaveBeenCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-11-29', endsOn: null, name: null },
    });
  });

  it('switch on during a manual season shows yesterday as its end and returns { kind: automatic }', () => {
    const { element, requested, toggle, primary } = render(manualData);
    expect(element.querySelector('.season-form')).not.toBeNull();

    toggle(true);

    expect(element.querySelector('.season-form')).toBeNull();
    expect(element.textContent).toContain(
      "La saison manuelle « Saison d'hiver » (depuis le 15/11/2026) s'arrêtera le 28/11/2026.",
    );
    expect(element.textContent).toContain("« Saison 2026-2027 (2) » jusqu'au 31/08/2027");
    expect(element.textContent).toContain('Repasser en automatique');
    primary().click();

    expect(requested).toHaveBeenCalledWith({ kind: 'automatic' });
  });

  it('primary is disabled when already automatic and the switch is on', () => {
    const { element, requested, primary } = render(automaticData);

    expect(element.querySelector('.season-form')).toBeNull();
    expect(primary().classList).toContain('disabled');
    primary().click();

    expect(requested).not.toHaveBeenCalled();
  });

  it('asks the page to send the season without closing itself', () => {
    const { dialogRef, requested, toggle, primary } = render(automaticData);
    toggle(false);

    primary().click();

    expect(requested).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('while the request runs, the primary button loads and cannot send it again', () => {
    const { fixture, requested, loading, toggle, primary } = render(automaticData);
    toggle(false);

    loading.set(true);
    fixture.detectChanges();

    expect(primary().classList).toContain('loading');
    primary().click();
    expect(requested).not.toHaveBeenCalled();
  });

  it('shows a refusal inside the popup and keeps the form as it was', () => {
    const { fixture, popup, element, dialogRef, requested, error, toggle, primary } =
      render(automaticData);
    toggle(false);
    popup.onNameChange("Saison d'hiver");
    popup.onStartChange(dayToLocalDate('2026-09-01'));
    fixture.detectChanges();
    primary().click();

    error.set('Une saison commence déjà à cette date.');
    fixture.detectChanges();

    const notice = element.querySelector('.season-request-error');
    expect(notice?.getAttribute('role')).toBe('alert');
    expect(notice?.textContent).toContain('Une saison commence déjà à cette date.');
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(popup.name()).toBe("Saison d'hiver");
    expect(popup.startsOn()).toBe('2026-09-01');
    expect(element.querySelector<HTMLInputElement>('app-input-date input')!.value).toBe(
      '01/09/2026',
    );

    // Corrected and sent again.
    popup.onStartChange(dayToLocalDate('2026-09-02'));
    fixture.detectChanges();
    primary().click();
    expect(requested).toHaveBeenLastCalledWith({
      kind: 'manual',
      input: { startsOn: '2026-09-02', endsOn: null, name: "Saison d'hiver" },
    });
  });

  it('clears the refusal as soon as a field is edited, and shows the next one', () => {
    const { fixture, popup, element, error, toggle, primary } = render(automaticData);
    const notice = () => element.querySelector('.season-request-error');
    const refuse = (message: string) => {
      primary().click();
      error.set(message);
      fixture.detectChanges();
    };
    toggle(false);

    refuse('Une saison commence déjà à cette date.');
    expect(notice()).not.toBeNull();
    popup.onNameChange('Hiver');
    fixture.detectChanges();
    expect(notice()).toBeNull();

    refuse('Une saison commence déjà à cette date.');
    expect(notice()).not.toBeNull();
    popup.onStartChange(dayToLocalDate('2026-09-02'));
    fixture.detectChanges();
    expect(notice()).toBeNull();

    refuse('Une saison commence déjà à cette date.');
    popup.onEndChange(dayToLocalDate('2026-12-31'));
    fixture.detectChanges();
    expect(notice()).toBeNull();

    refuse('Réessayez plus tard.');
    expect(notice()?.textContent).toContain('Réessayez plus tard.');
    toggle(true);
    expect(notice()).toBeNull();
  });

  it('shows a refusal to resume the automatic seasons as well', () => {
    const { fixture, element, error } = render(manualData);
    error.set('Réessayez plus tard.');
    fixture.detectChanges();

    expect(element.querySelector('.season-request-error')?.textContent).toContain(
      'Réessayez plus tard.',
    );
  });

  it('cancel closes the popup without a request', () => {
    const { element, dialogRef, requested } = render(automaticData);

    element.querySelector<HTMLElement>('.actions app-button .button')!.click();

    expect(dialogRef.close).toHaveBeenCalledWith();
    expect(requested).not.toHaveBeenCalled();
  });

  it('opens the calendar of a date field once opened as a dialog', async () => {
    TestBed.configureTestingModule({});
    const dialogRef = TestBed.inject(Dialog).open(ManageTrainingSeasonPopup, {
      data: { ...automaticData, automatic: false, loading: signal(false), error: signal(null) },
    });
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener('error', onError);
    try {
      TestBed.tick();
      const icon = document.querySelector<HTMLElement>(
        'app-manage-training-season-popup app-input-date app-icon',
      );
      expect(icon).not.toBeNull();

      icon!.click();
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(errors).toEqual([]);
      expect(document.querySelector('mat-calendar')).not.toBeNull();
    } finally {
      window.removeEventListener('error', onError);
      dialogRef.close();
    }
  });
});
