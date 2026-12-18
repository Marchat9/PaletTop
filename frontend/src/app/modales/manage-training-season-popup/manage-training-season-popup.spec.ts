import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  TrainingSeasonDto,
  TrainingSessionSummaryDto,
} from 'src/app/store/training/training.models';
import {
  ManageTrainingSeasonData,
  ManageTrainingSeasonPopup,
} from './manage-training-season-popup';

const AUTO: TrainingSeasonDto = {
  id: '2026-09-01',
  name: 'Saison 2026-2027',
  from: '2026-09-01',
  to: '2027-09-01',
  manual: false,
};
const AUTUMN: TrainingSeasonDto = {
  id: 'u1',
  name: 'Champ interne automne',
  from: '2026-10-01',
  to: '2026-12-16',
  manual: true,
};

const session = (code: string, date: string, countsInStats = true): TrainingSessionSummaryDto => ({
  code,
  name: null,
  date,
  status: 'CLOSED',
  participantsCount: 6,
  countsInStats,
});

function render(seasons: TrainingSeasonDto[] = [AUTO, AUTUMN]) {
  const seasonsSignal = signal(seasons);
  const sessions = signal([
    session('A', '2026-10-14T18:00:00.000Z'),
    session('B', '2026-12-02T18:00:00.000Z'),
    session('C', '2026-11-03T18:00:00.000Z', false),
  ]);
  const loading = signal(false);
  const error = signal<string | null>(null);
  const data: ManageTrainingSeasonData = {
    seasons: seasonsSignal,
    sessions,
    today: '2026-11-29',
    loading,
    error,
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: DialogRef, useValue: { close: vi.fn() } },
      { provide: DIALOG_DATA, useValue: data },
    ],
  });
  const fixture = TestBed.createComponent(ManageTrainingSeasonPopup);
  const requested = vi.fn();
  const switched = vi.fn();
  fixture.componentInstance.seasonRequested.subscribe(requested);
  fixture.componentInstance.countsInStatsChanged.subscribe(switched);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(element.querySelectorAll<HTMLButtonElement>('.season-row'));
  const pick = (name: string) => {
    rows()
      .find((row) => row.textContent?.includes(name))!
      .click();
    fixture.detectChanges();
  };
  const add = () => {
    element.querySelector<HTMLElement>('app-season-list app-button .button')!.click();
    fixture.detectChanges();
  };
  return { fixture, element, requested, switched, rows, pick, add, seasonsSignal, loading, error };
}

describe('ManageTrainingSeasonPopup', () => {
  it('lists every season, the one inside another indented under it, and opens the current one', () => {
    const { element, rows } = render();

    expect(rows()).toHaveLength(2);
    expect(rows()[0].textContent).toContain('Saison 2026-2027');
    expect(element.querySelector('li.depth-1 .season-row')?.textContent).toContain(
      'Champ interne automne',
    );
    expect(element.querySelector('.detail-title')?.textContent).toContain('Saison 2026-2027');
  });

  it('lists only the sessions of the period shown, with their switch', () => {
    const { element, pick } = render();

    pick('Champ interne automne');

    expect(element.querySelectorAll('app-season-detail app-switch')).toHaveLength(3);
    expect(element.querySelector('.sessions-header .count')?.textContent).toContain(
      '3 séances · 2 comptées',
    );
  });

  it('emits the switch of a session at once', () => {
    const { element, pick, switched } = render();
    pick('Champ interne automne');

    const input = element.querySelector<HTMLInputElement>('app-season-detail app-switch input')!;
    input.checked = !input.checked;
    input.dispatchEvent(new Event('change'));

    expect(switched).toHaveBeenCalledTimes(1);
    expect(switched.mock.calls[0][0]).toEqual({
      sessionCode: expect.any(String),
      countsInStats: expect.any(Boolean),
    });
  });

  it('shows an automatic season read-only, without delete', () => {
    const { element } = render();

    expect(element.querySelector('app-season-detail app-input-text')).toBeNull();
    expect(element.querySelector('.delete-button')).toBeNull();
  });

  it('shows the fields and a delete button for a custom season', () => {
    const { element, pick } = render();

    pick('Champ interne automne');

    expect(element.querySelector('.delete-button')).not.toBeNull();
    expect(element.querySelector('app-season-detail app-input-text')).not.toBeNull();
  });

  it('opens an empty season to write from « Ajouter une saison » and sends its creation', () => {
    const { fixture, element, requested, add } = render();

    add();
    expect(element.querySelector('.detail-title')?.textContent).toContain('Nouvelle saison');
    fixture.componentInstance.onSaved({
      name: 'Hiver',
      startsOn: '2026-12-01',
      endsOn: '2027-02-28',
    });

    expect(requested).toHaveBeenCalledWith({
      kind: 'create',
      input: { name: 'Hiver', startsOn: '2026-12-01', endsOn: '2027-02-28' },
    });
  });

  it('sends the update of the season shown', () => {
    const { fixture, pick, requested } = render();
    pick('Champ interne automne');

    fixture.componentInstance.onSaved({
      name: 'Champ interne',
      startsOn: '2026-10-01',
      endsOn: '2026-12-15',
    });

    expect(requested).toHaveBeenCalledWith({
      kind: 'update',
      seasonId: 'u1',
      input: { name: 'Champ interne', startsOn: '2026-10-01', endsOn: '2026-12-15' },
    });
  });

  it('shows the new season once the creation went through', () => {
    const { fixture, element, seasonsSignal, loading, add } = render();
    add();
    fixture.componentInstance.onSaved({
      name: 'Hiver',
      startsOn: '2026-12-01',
      endsOn: '2027-02-28',
    });

    loading.set(true);
    fixture.detectChanges();
    TestBed.tick();
    seasonsSignal.set([
      AUTO,
      AUTUMN,
      { id: 'u2', name: 'Hiver', from: '2026-12-01', to: '2027-03-01', manual: true },
    ]);
    loading.set(false);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();

    expect(element.querySelector('.detail-title')?.textContent).toContain('Hiver');
  });

  it('shows the refusal of the server in the detail', () => {
    const { fixture, element, error, pick } = render();
    pick('Champ interne automne');

    fixture.componentInstance.onSaved({ name: 'x', startsOn: '2026-12-01', endsOn: '2026-12-02' });
    error.set('La fin de la saison ne peut pas précéder son début.');
    fixture.detectChanges();

    expect(element.textContent).toContain('La fin de la saison ne peut pas précéder son début.');
  });
});
