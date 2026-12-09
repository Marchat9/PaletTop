import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { AdminMatchView } from 'src/app/models/admin-match.model';
import { ScoreUpdate } from 'src/app/models/score-update.model';
import { AdminMatchRow } from './admin-match-row';
import { MatchScoreSheet } from './match-score-sheet/match-score-sheet';

const MATCH: AdminMatchView = {
  id: 'm6',
  status: 'VALIDATED',
  isBye: false,
  scoreA: 6,
  scoreB: 13,
  plateNumber: 6,
  teamA: 'Les Vendéens',
  teamB: 'US Saint-Malo',
  startedAt: null,
  finishedAt: null,
};

interface RenderOptions {
  editing?: boolean;
  editable?: boolean;
  match?: AdminMatchView;
  mobile?: boolean;
}

function render({
  editing = false,
  editable = true,
  match = MATCH,
  mobile = false,
}: RenderOptions = {}) {
  const sheetClosed = new Subject<ScoreUpdate | undefined>();
  const dialog = { open: vi.fn(() => ({ closed: sheetClosed })) };
  TestBed.configureTestingModule({
    providers: [
      { provide: Dialog, useValue: dialog },
      { provide: BreakpointObserver, useValue: { isMatched: () => mobile } },
    ],
  });
  const fixture = TestBed.createComponent(AdminMatchRow);
  fixture.componentRef.setInput('match', match);
  fixture.componentRef.setInput('pointsPerGame', 13);
  fixture.componentRef.setInput('editable', editable);
  fixture.componentRef.setInput('editing', editing);
  fixture.componentRef.setInput('showLiveStatus', false);
  fixture.detectChanges();
  const submitted: ScoreUpdate[] = [];
  let editRequests = 0;
  let cancels = 0;
  fixture.componentInstance.scoreSubmitted.subscribe((update) => submitted.push(update));
  fixture.componentInstance.editRequested.subscribe(() => editRequests++);
  fixture.componentInstance.editCancelled.subscribe(() => cancels++);
  return {
    fixture,
    row: fixture.componentInstance,
    root: fixture.nativeElement as HTMLElement,
    dialog,
    sheetClosed,
    submitted,
    editRequests: () => editRequests,
    cancels: () => cancels,
  };
}

describe('AdminMatchRow', () => {
  it('shows the plate, each team with its score, and highlights the winner', () => {
    const { root } = render();

    expect(root.querySelector('.plate .plate-label')?.textContent?.trim()).toBe('Plaque');
    expect(root.querySelector('.plate .plate-number')?.textContent?.trim()).toBe('6');
    expect(root.querySelector('.score-a')?.textContent?.trim()).toBe('6');
    expect(root.querySelector('.score-b')?.textContent?.trim()).toBe('13');
    expect(root.querySelector('.team-b')?.classList).toContain('winner');
    expect(root.querySelector('.team-a')?.classList).not.toContain('winner');
  });

  it('is a button only when the match can be corrected', () => {
    expect(render({ editable: true }).root.querySelector('button.match-row')).not.toBeNull();
    TestBed.resetTestingModule();
    const locked = render({ editable: false }).root;
    expect(locked.querySelector('button.match-row')).toBeNull();
    expect(locked.querySelector('div.match-row')).not.toBeNull();
  });

  it('asks the parent to correct in the line on desktop', () => {
    const { root, dialog, editRequests } = render({ mobile: false });

    (root.querySelector('button.match-row') as HTMLElement).click();

    expect(editRequests()).toBe(1);
    expect(dialog.open).not.toHaveBeenCalled();
  });

  it('opens the bottom sheet on mobile and submits the score it returns', () => {
    const { root, dialog, sheetClosed, submitted, editRequests } = render({ mobile: true });

    (root.querySelector('button.match-row') as HTMLElement).click();
    expect(dialog.open).toHaveBeenCalledWith(
      MatchScoreSheet,
      expect.objectContaining({
        data: { match: MATCH, pointsPerGame: 13 },
        panelClass: 'match-score-sheet-panel',
      }),
    );
    expect(editRequests()).toBe(0);

    sheetClosed.next({ matchId: 'm6', scoreA: 13, scoreB: 9 });
    expect(submitted).toEqual([{ matchId: 'm6', scoreA: 13, scoreB: 9 }]);
  });

  it('lets a final be scored up to its own target, in the line and in the sheet', () => {
    const final: AdminMatchView = { ...MATCH, targetScore: 15 };
    const { root, dialog } = render({ match: final, mobile: true });

    (root.querySelector('button.match-row') as HTMLElement).click();
    expect(dialog.open).toHaveBeenCalledWith(
      MatchScoreSheet,
      expect.objectContaining({ data: { match: final, pointsPerGame: 15 } }),
    );
  });

  it('submits nothing when the sheet is cancelled', () => {
    const { root, sheetClosed, submitted } = render({ mobile: true });

    (root.querySelector('button.match-row') as HTMLElement).click();
    sheetClosed.next(undefined);

    expect(submitted).toEqual([]);
  });

  it('turns the line into the correction and shows the previous score', () => {
    const { root, row } = render({ editing: true });

    expect(root.querySelectorAll('app-score-stepper')).toHaveLength(2);
    expect(row.draftScoreA()).toBe(6);
  });

  it('saves only a changed score, with Enter from a score field', () => {
    const { root, row, submitted } = render({ editing: true });
    const field = root.querySelector('app-score-stepper input') as HTMLInputElement;

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(submitted).toEqual([]);

    row.draftScoreA.set(13);
    row.draftScoreB.set(9);
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(submitted).toEqual([{ matchId: 'm6', scoreA: 13, scoreB: 9 }]);
  });

  it('validates an ended match as it is, without a changed score', () => {
    const { root, submitted } = render({ editing: true, match: { ...MATCH, status: 'ENDED' } });
    const save = root.querySelector('button.save') as HTMLButtonElement;

    expect(save.disabled).toBe(false);
    save.click();
    expect(submitted).toEqual([{ matchId: 'm6', scoreA: 6, scoreB: 13 }]);
  });

  it('cancels the correction with Escape and drops the draft when reopened', () => {
    const { fixture, root, row, cancels } = render({ editing: true });
    row.draftScoreA.set(11);

    root
      .querySelector('.is-editing')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cancels()).toBe(1);

    fixture.componentRef.setInput('editing', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();
    expect(row.draftScoreA()).toBe(6);
  });

  it('shows a bye without score nor correction', () => {
    const { root } = render({ match: { ...MATCH, isBye: true, teamB: null } });

    expect(root.querySelector('.bye-badge')?.textContent).toContain('Exempté');
    expect(root.querySelector('button')).toBeNull();
  });

  it('does not print the stored score of a qualifying bye (13-6)', () => {
    const { root } = render({
      match: { ...MATCH, isBye: true, teamB: null, scoreA: 13, scoreB: 6, byeWin: true },
    });

    const text = root.textContent ?? '';
    expect(text).toContain('Exempté');
    expect(text).not.toContain('13');
    expect(text).not.toContain('6');
  });

  it('shows a training rest as a rest, not as an exempt', () => {
    const { root } = render({ match: { ...MATCH, isBye: true, isRest: true, teamB: null } });

    expect(root.querySelector('.bye-badge')?.textContent?.trim()).toBe('Au repos ce round');
  });
});

describe('AdminMatchRow player names', () => {
  it('shows them under each team', () => {
    const fixture = TestBed.createComponent(AdminMatchRow);
    fixture.componentRef.setInput('match', {
      id: 'm1',
      status: 'ONGOING',
      isBye: false,
      plateNumber: 1,
      teamA: 'Les As',
      teamB: 'Les Rois',
      playersA: ['Ana'],
      playersB: ['Bob'],
      scoreA: 0,
      scoreB: 0,
      startedAt: null,
      finishedAt: null,
    });
    fixture.componentRef.setInput('pointsPerGame', 13);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.team-a')?.textContent).toContain('Ana');
    expect(root.querySelector('.team-b')?.textContent).toContain('Bob');
  });

  it('shows the number in a badge and the players instead of the name', () => {
    const fixture = TestBed.createComponent(AdminMatchRow);
    fixture.componentRef.setInput('match', {
      id: 'm1',
      status: 'ONGOING',
      isBye: false,
      plateNumber: 1,
      teamA: 'Les As',
      teamB: 'Les Rois',
      playersA: ['Ana'],
      playersB: ['Bob'],
      numberA: 3,
      numberB: 4,
      hideNameA: true,
      hideNameB: true,
      scoreA: 0,
      scoreB: 0,
      startedAt: null,
      finishedAt: null,
    });
    fixture.componentRef.setInput('pointsPerGame', 13);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const teamA = root.querySelector('.team-a')!;
    expect(teamA.querySelector('.badge')?.textContent?.trim()).toBe('N°3');
    expect(teamA.textContent).toContain('Ana');
    expect(teamA.textContent).not.toContain('Les As');
    expect(root.querySelector('.team-b .badge')?.textContent?.trim()).toBe('N°4');
  });
});
