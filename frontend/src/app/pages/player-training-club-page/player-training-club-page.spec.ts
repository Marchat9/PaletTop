import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TrainingNotRegisteredPopup } from 'src/app/modales/training-not-registered-popup/training-not-registered-popup';
import { loadTrainingClubView } from 'src/app/store/training/training.actions';
import {
  TrainingClubViewDto,
  TrainingClubViewOwner,
  TrainingClubViewSessionDto,
} from 'src/app/store/training/training.models';
import {
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewIsLoading,
  selectTrainingClubViewOwner,
} from 'src/app/store/training/training.selectors';
import { PlayerTrainingClubPage } from './player-training-club-page';

function session(overrides: Partial<TrainingClubViewSessionDto>): TrainingClubViewSessionDto {
  return {
    code: '111111',
    name: null,
    date: '2026-12-17T18:30:00.000Z',
    status: 'OPEN',
    participantsCount: 6,
    participated: true,
    participantCode: '4821',
    result: null,
    ...overrides,
  };
}

const VIEW: TrainingClubViewDto = {
  clubName: 'Palet Lyon',
  memberId: 'mb1',
  memberName: 'Lucie',
  sessions: [
    session({ code: '111111', name: 'Tournoi du jeudi' }),
    session({ code: '222222', name: null, participated: false, participantCode: null }),
    session({
      code: '333333',
      name: 'Séance de rentrée',
      status: 'CLOSED',
      result: { played: 5, wins: 3, losses: 2, rank: 2, of: 8 },
    }),
    session({
      code: '444444',
      name: 'Séance ratée',
      status: 'CLOSED',
      participated: false,
      participantCode: null,
    }),
  ],
  pastTotal: 2,
  focusSession: null,
};

function setup(
  options: {
    view?: TrainingClubViewDto | null;
    loading?: boolean;
    error?: string | null;
    owner?: TrainingClubViewOwner | null;
  } = {},
) {
  const { view = VIEW, loading = false, error = null, owner = null } = options;
  const routerMock = { navigate: vi.fn() };
  const dialogMock = { open: vi.fn() };
  TestBed.configureTestingModule({
    imports: [PlayerTrainingClubPage],
    providers: [
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({ clubCode: 'PALET-LYON', memberCode: '7KQ2' })),
        },
      },
      { provide: Router, useValue: routerMock },
      { provide: Dialog, useValue: dialogMock },
      provideMockStore({
        selectors: [
          { selector: selectTrainingClubView, value: view },
          { selector: selectTrainingClubViewIsLoading, value: loading },
          { selector: selectTrainingClubViewError, value: error },
          { selector: selectTrainingClubViewOwner, value: owner },
        ],
      }),
    ],
  });
  const dispatchSpy = vi.spyOn(TestBed.inject(MockStore), 'dispatch');
  const fixture = TestBed.createComponent(PlayerTrainingClubPage);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const clickButton = (root: ParentNode, label: string) =>
    Array.from(root.querySelectorAll<HTMLElement>('app-button'))
      .find((button) => button.textContent?.includes(label))
      ?.querySelector<HTMLElement>('.button')
      ?.click();
  return { fixture, host, routerMock, dialogMock, dispatchSpy, clickButton };
}

describe('PlayerTrainingClubPage', () => {
  it('loads the club view with the route codes', () => {
    const { dispatchSpy } = setup();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
  });

  it('reuses the view just loaded for the same codes (by the sign-in popup)', () => {
    const { dispatchSpy } = setup({
      owner: { clubCode: 'PALET-LYON', memberCode: '7KQ2', loadedAt: Date.now() },
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: loadTrainingClubView.type }),
    );
  });

  it('reloads the view of other codes', () => {
    const { dispatchSpy } = setup({
      owner: { clubCode: 'PALET-LYON', memberCode: '0001', loadedAt: Date.now() },
    });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
  });

  it('reloads the view of the same codes once it is no longer fresh', () => {
    const { dispatchSpy } = setup({
      owner: { clubCode: 'PALET-LYON', memberCode: '7KQ2', loadedAt: Date.now() - 60_000 },
    });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
  });

  it('shows a loading state while loading', () => {
    const { host } = setup({ view: null, loading: true });

    expect(host.querySelector('app-page-state .page-state')?.classList).toContain('loading');
  });

  it('shows the error with a way to type the codes again', () => {
    const { host, routerMock, clickButton } = setup({
      view: null,
      error: 'Code club ou code joueur incorrect.',
    });

    expect(host.textContent).toContain('Code club ou code joueur incorrect.');
    clickButton(host, 'Ressaisir mes codes');
    expect(routerMock.navigate).toHaveBeenCalledWith(['/player/training']);
  });

  it('shows the club, the member, one card per open session and the history', () => {
    const { host } = setup();

    expect(host.querySelector('.club-header .club-label')?.textContent).toBe('Mon club :');
    expect(host.querySelector('.club-header .eyebrow')?.textContent?.trim()).toBe('Palet Lyon');
    expect(host.querySelector('.club-header')?.textContent).toContain('Lucie');
    const open = host.querySelectorAll('app-training-club-open-session');
    expect(open).toHaveLength(2);
    expect(open[0].textContent).toContain('Tournoi du jeudi');
    expect(open[1].textContent).toContain('jeu. 17/12');
    expect(host.querySelectorAll('app-training-club-history .row')).toHaveLength(2);
    expect(host.textContent).toContain('Mes statistiques');
  });

  it('joins a session the player takes part in', () => {
    const { host, routerMock, clickButton } = setup();

    clickButton(host.querySelectorAll('app-training-club-open-session')[0], 'Rejoindre');

    expect(routerMock.navigate).toHaveBeenCalledWith([
      '/player/training',
      'PALET-LYON',
      '7KQ2',
      'session',
      '111111',
    ]);
  });

  it('asks the view again, then explains, for a session the player is still not registered to', () => {
    const { fixture, host, routerMock, dialogMock, dispatchSpy, clickButton } = setup();
    dispatchSpy.mockClear();

    clickButton(host.querySelectorAll('app-training-club-open-session')[1], 'Rejoindre');
    fixture.detectChanges();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
    expect(routerMock.navigate).not.toHaveBeenCalled();
    expect(dialogMock.open).toHaveBeenCalledWith(
      TrainingNotRegisteredPopup,
      expect.objectContaining({ data: { sessionLabel: 'jeu. 17/12' } }),
    );
  });

  it('joins without a refresh once the admin has registered the player', () => {
    const { fixture, host, routerMock, dialogMock, clickButton } = setup();
    const refreshed: TrainingClubViewDto = {
      ...VIEW,
      sessions: VIEW.sessions.map((candidate) =>
        candidate.code === '222222'
          ? { ...candidate, participated: true, participantCode: '9999' }
          : candidate,
      ),
    };
    const store = TestBed.inject(MockStore);

    clickButton(host.querySelectorAll('app-training-club-open-session')[1], 'Rejoindre');
    store.overrideSelector(selectTrainingClubView, refreshed);
    store.refreshState();
    fixture.detectChanges();

    expect(dialogMock.open).not.toHaveBeenCalled();
    expect(routerMock.navigate).toHaveBeenCalledWith([
      '/player/training',
      'PALET-LYON',
      '7KQ2',
      'session',
      '222222',
    ]);
  });

  it('shows empty states without open session or history', () => {
    const { host } = setup({ view: { ...VIEW, sessions: [] } });

    expect(host.textContent).toContain('Aucune séance ouverte pour le moment.');
    expect(host.textContent).toContain("Aucune séance pour l'instant.");
  });

  it('opens the statistics', () => {
    const { host, routerMock } = setup();

    host.querySelector<HTMLElement>('.stats-link .button')?.click();

    expect(routerMock.navigate).toHaveBeenCalledWith([
      '/player/training',
      'PALET-LYON',
      '7KQ2',
      'stats',
    ]);
  });
});
