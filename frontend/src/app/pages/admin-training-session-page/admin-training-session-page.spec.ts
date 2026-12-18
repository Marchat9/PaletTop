import { Dialog } from '@angular/cdk/dialog';
import { BreakpointObserver } from '@angular/cdk/layout';
import { selectLocalStorageData } from 'src/app/store/app-config/app-config.selectors';
import {
  removeLocalStorageData,
  setLocalStorageData,
} from 'src/app/store/app-config/app-config.actions';
import { skipRoundConfirmationKey } from 'src/app/store/app-config/round-confirmation';
import { ConfirmationPopupComponent } from 'src/app/modales/confirmation-popup/confirmation-popup';
import { generateTrainingRound } from 'src/app/store/training/training.round.actions';
import { NotAPlayerPopup } from 'src/app/modales/not-a-player-popup/not-a-player-popup';
import { RemovePlayerPopup } from 'src/app/modales/remove-player-popup/remove-player-popup';
import { LeaderboardPopup } from 'src/app/modales/leaderboard-popup/leaderboard-popup';
import {
  checkinTrainingParticipant,
  closeTrainingSession,
  loadTrainingClubLeaderboard,
  removeTrainingParticipant,
} from 'src/app/store/training/training.session.actions';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { Actions } from '@ngrx/effects';
import { Action } from '@ngrx/store';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { resyncRequested } from 'src/app/store/realtime/realtime.actions';
import { connectTrainingSessionAdministrator } from 'src/app/store/training/training.session.actions';
import {
  AdminTrainingDto,
  TrainingMatchStatus,
  TrainingParticipantAdminDto,
  TrainingRoundDto,
  TrainingSessionAdminDto,
} from 'src/app/store/training/training.models';
import {
  selectAdminUpdateTrainingScoreLoading,
  selectCheckinTrainingParticipantError,
  selectCheckinTrainingParticipantLoading,
  selectCloseTrainingSessionError,
  selectCloseTrainingSessionLoading,
  selectCreateTrainingTeamLoading,
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingData,
  selectCurrentTrainingSessionData,
  selectCurrentTrainingSessionError,
  selectCurrentTrainingSessionIsLoading,
  selectCancelTrainingRoundLoading,
  selectGenerateTrainingRoundLoading,
  selectLastCheckedInTrainingParticipant,
  selectTrainingLeaderboard,
  selectTrainingLeaderboardIsLoading,
  selectTrainingRounds,
  selectTrainingRoundsIsLoading,
} from 'src/app/store/training/training.selectors';
import { AdminTrainingSessionPage } from './admin-training-session-page';

function buildTraining(): AdminTrainingDto {
  return {
    id: 't1',
    code: 'LAITON-2026',
    name: 'Entraînement du jeudi',
    createdAt: new Date().toISOString(),
    members: [
      { id: 'm1', name: 'Jean Dubois', code: '0001' },
      { id: 'm2', name: 'Marie Lefèvre', code: '0002' },
    ],
    adminMemberId: null,
  };
}

/** The group admin as a club member: their member code differs from their session code. */
const ADMIN_MEMBER = { id: 'm9', name: 'Admin', code: '0009' };

function buildSession(): TrainingSessionAdminDto {
  return {
    id: 's1',
    code: '1234',
    name: null,
    trainingCode: 'LAITON-2026',
    date: new Date().toISOString(),
    status: 'OPEN',
    playersPerTeam: 2,
    allowedTeamSizes: [1, 2],
    preferTargetTeamSize: true,
    plateCount: 4,
    teamComposition: 'RANDOM',
    avoidSamePartnerConsecutive: true,
    avoidSameOpponentConsecutive: true,
    pointsPerGame: 13,
    createdAt: new Date().toISOString(),
    participants: [
      { id: 'p1', name: 'Jean Dubois', status: 'PRESENT', code: '4821', memberId: 'm1' },
      { id: 'p2', name: 'Denis Lamy', status: 'LEFT', code: '6512' },
    ],
    teams: [],
  };
}

interface SetupOptions {
  localStorageData?: Record<string, unknown>;
  generateLoading?: boolean;
  mobile?: boolean;
  queryParams?: Record<string, string>;
}

function setup({
  localStorageData = {},
  generateLoading = false,
  mobile = false,
  queryParams = {},
}: SetupOptions = {}) {
  const activatedRoute = {
    paramMap: of(convertToParamMap({ trainingCode: 'LAITON-2026', sessionCode: '1234' })),
    queryParamMap: of(convertToParamMap(queryParams)),
  } as unknown as ActivatedRoute;
  const routerMock = { navigate: vi.fn() };
  const dialogMock = { open: vi.fn() };
  const actions$ = new Subject<Action>();

  TestBed.configureTestingModule({
    imports: [AdminTrainingSessionPage],
    providers: [
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Router, useValue: routerMock },
      { provide: Dialog, useValue: dialogMock },
      { provide: Actions, useValue: actions$ },
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: mobile }), isMatched: () => mobile },
      },
      provideMockStore({
        selectors: [
          { selector: selectCurrentTrainingData, value: buildTraining() },
          {
            selector: selectCurrentTrainingAdminInformations,
            value: { code: 'LAITON-2026', password: 'secret' },
          },
          { selector: selectCurrentTrainingSessionData, value: buildSession() },
          { selector: selectCurrentTrainingSessionError, value: null },
          { selector: selectCurrentTrainingSessionIsLoading, value: false },
          { selector: selectTrainingRounds, value: [] },
          { selector: selectTrainingRoundsIsLoading, value: false },
          { selector: selectTrainingLeaderboard, value: [] },
          { selector: selectTrainingLeaderboardIsLoading, value: false },
          { selector: selectLastCheckedInTrainingParticipant, value: null },
          { selector: selectCheckinTrainingParticipantLoading, value: false },
          { selector: selectCheckinTrainingParticipantError, value: null },
          { selector: selectCreateTrainingTeamLoading, value: false },
          { selector: selectGenerateTrainingRoundLoading, value: generateLoading },
          { selector: selectCancelTrainingRoundLoading, value: false },
          { selector: selectLocalStorageData, value: localStorageData },
          { selector: selectCloseTrainingSessionLoading, value: false },
          { selector: selectCloseTrainingSessionError, value: null },
          { selector: selectAdminUpdateTrainingScoreLoading, value: false },
        ],
      }),
    ],
  });

  const fixture = TestBed.createComponent(AdminTrainingSessionPage);
  const store = TestBed.inject(MockStore);
  fixture.detectChanges();

  return { fixture, store, routerMock, dialogMock, actions$ };
}

describe('AdminTrainingSessionPage', () => {
  describe('highlighted closing button', () => {
    it('is off by default', () => {
      const { fixture } = setup();
      fixture.detectChanges();

      expect(fixture.componentInstance.highlightClose()).toBe(false);
    });

    it('turns on with the query param of the club page', () => {
      // jsdom has no scrollIntoView.
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        value: vi.fn(),
        configurable: true,
      });
      const { fixture } = setup({ queryParams: { surbrillance: 'cloture' } });
      fixture.detectChanges();

      expect(fixture.componentInstance.highlightClose()).toBe(true);
      delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    });
  });

  describe('popups come from the bottom on mobile', () => {
    const team = { id: 'tm1', kind: 'FIXED', name: 'Les Laitons', members: [] };

    it.each([
      [true, 'popup-sheet-panel'],
      [false, 'dialog-panel'],
    ])('the round confirmation (mobile: %s) uses %s', (mobile, panelClass) => {
      const { fixture, dialogMock } = setup({ mobile });
      dialogMock.open.mockReturnValue({ closed: of(false) });

      fixture.componentInstance.generateRound();

      expect(dialogMock.open.mock.calls[0][1].panelClass).toBe(panelClass);
    });

    it.each([
      [true, 'popup-sheet-panel'],
      [false, 'dialog-panel'],
    ])('the team dissolving confirmation (mobile: %s) uses %s', (mobile, panelClass) => {
      const { fixture, dialogMock } = setup({ mobile });
      dialogMock.open.mockReturnValue({ closed: of(false) });

      fixture.componentInstance.dissolveTeam(team as never);

      expect(dialogMock.open.mock.calls[0][1].panelClass).toBe(panelClass);
    });

    it.each([
      [true, 'popup-sheet-panel', true],
      [false, 'dialog-panel-large', false],
    ])('the check-in popup (mobile: %s) uses %s', (mobile, panelClass, sheet) => {
      const { fixture, dialogMock } = setup({ mobile });

      fixture.componentInstance.openCheckin();

      expect(dialogMock.open.mock.calls[0][1].panelClass).toBe(panelClass);
      expect(dialogMock.open.mock.calls[0][1].data.mobile).toBe(sheet);
    });
  });

  describe('carte guidée', () => {
    const jean = {
      id: 'p1',
      name: 'Jean Dubois',
      status: 'PRESENT',
      code: '4821',
      memberId: 'm1',
    } as TrainingParticipantAdminDto;

    it('opens the remove-player popup with the present players, before the first round', () => {
      const { fixture, dialogMock } = setup();
      dialogMock.open.mockReturnValue({ closed: of(undefined) });

      fixture.componentInstance.removePlayer();

      expect(dialogMock.open.mock.calls[0][0]).toBe(RemovePlayerPopup);
      const data = dialogMock.open.mock.calls[0][1].data;
      expect(data.participants.map((p: TrainingParticipantAdminDto) => p.id)).toEqual(['p1']);
    });

    it('asks for confirmation of the chosen player, and removes only once confirmed', () => {
      const { fixture, store, dialogMock } = setup();
      dialogMock.open
        .mockReturnValueOnce({ closed: of(jean) })
        .mockReturnValueOnce({ closed: of(true) });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.removePlayer();

      const confirmation = dialogMock.open.mock.calls[1];
      expect(confirmation[0]).toBe(ConfirmationPopupComponent);
      expect(confirmation[1].data.message).toContain('simplement enlevé(e) de la liste');
      expect(dispatchSpy).toHaveBeenCalledWith(
        removeTrainingParticipant({ sessionCode: '1234', participantId: 'p1' }),
      );
    });

    it('removes nobody when the confirmation is refused', () => {
      const { fixture, store, dialogMock } = setup();
      dialogMock.open
        .mockReturnValueOnce({ closed: of(jean) })
        .mockReturnValueOnce({ closed: of(false) });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.removePlayer();

      expect(dispatchSpy).not.toHaveBeenCalledWith(
        removeTrainingParticipant({ sessionCode: '1234', participantId: 'p1' }),
      );
    });

    it('ends the session with plain sentences, going back first, and only once confirmed', () => {
      const { fixture, store, dialogMock } = setup();
      dialogMock.open.mockReturnValue({ closed: of(true) });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.closeSession();

      const data = dialogMock.open.mock.calls[0][1].data;
      expect(data.title).toBe('Terminer la séance ?');
      expect(data.points).toEqual([
        'Plus aucun joueur ne pourra être inscrit.',
        'Le classement de la séance sera figé.',
      ]);
      expect(data.stacked).toBe(true);
      expect(data.cancelLabel).toBe('Non, revenir en arrière');
      expect(data.confirmLabel).toBe('Oui, terminer la séance');
      expect(dispatchSpy).toHaveBeenCalledWith(closeTrainingSession({ sessionCode: '1234' }));
    });

    it('opens the creation of a fixed team and scrolls to the teams card', () => {
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      const { fixture } = setup();

      fixture.componentInstance.manageTeams();
      fixture.detectChanges();

      expect(scrollIntoView).toHaveBeenCalled();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.creation-panel'),
      ).not.toBeNull();
    });

    it('scrolls to the ranking of the session', () => {
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      const { fixture } = setup();

      fixture.componentInstance.showSessionRanking();

      expect(scrollIntoView).toHaveBeenCalled();
    });

    it('no longer offers a per-player menu in the participants card', () => {
      const { fixture } = setup();

      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          'app-session-participants app-button-icon',
        ),
      ).toBeNull();
    });
  });

  describe('« Jouer mes matchs »', () => {
    it('explains why instead, when the admin member is missing from the club roster', () => {
      const { fixture, store, dialogMock, routerMock } = setup();
      // Checked in as m9, but m9 is not (or no longer) in the roster: no member code to sign in with.
      store.overrideSelector(selectCurrentTrainingData, {
        ...buildTraining(),
        adminMemberId: 'm9',
      });
      store.overrideSelector(selectCurrentTrainingSessionData, {
        ...buildSession(),
        participants: [
          ...buildSession().participants,
          { id: 'p9', name: 'Admin', status: 'PRESENT', code: '9999', memberId: 'm9' },
        ],
      });
      store.refreshState();
      fixture.detectChanges();
      dialogMock.open.mockReturnValue({ closed: of(undefined) });

      fixture.componentInstance.playMyMatches();

      expect(dialogMock.open.mock.calls[0][0]).toBe(NotAPlayerPopup);
      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    /** The group admin is member m9, who is not checked in to this session. */
    function adminNotRegistered() {
      const context = setup();
      context.store.overrideSelector(selectCurrentTrainingData, {
        ...buildTraining(),
        members: [...buildTraining().members, ADMIN_MEMBER],
        adminMemberId: 'm9',
      });
      context.store.refreshState();
      return context;
    }

    it('goes to the player page when the admin is registered', () => {
      const { fixture, store, routerMock } = setup();
      store.overrideSelector(selectCurrentTrainingData, {
        ...buildTraining(),
        adminMemberId: 'm1',
      });
      store.refreshState();

      fixture.componentInstance.playMyMatches();

      expect(routerMock.navigate).toHaveBeenCalledWith(
        ['/player/training/LAITON-2026/0001/session/1234'],
        {
          queryParams: { adminTraining: 'LAITON-2026' },
        },
      );
    });

    it('explains why instead, when the admin is not registered as a player', () => {
      const { fixture, dialogMock, routerMock } = adminNotRegistered();
      dialogMock.open.mockReturnValue({ closed: of(undefined) });

      fixture.componentInstance.playMyMatches();

      expect(dialogMock.open.mock.calls[0][0]).toBe(NotAPlayerPopup);
      expect(dialogMock.open.mock.calls[0][1].data.canRegister).toBe(true);
      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    it('offers no registration when the group has no admin identity to register', () => {
      const { fixture, dialogMock } = setup();
      dialogMock.open.mockReturnValue({ closed: of(undefined) });

      fixture.componentInstance.playMyMatches();

      expect(dialogMock.open.mock.calls[0][1].data.canRegister).toBe(false);
    });

    it('does nothing more when the admin closes the explanation', () => {
      const { fixture, store, dialogMock } = adminNotRegistered();
      dialogMock.open.mockReturnValue({ closed: of(undefined) });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.playMyMatches();

      expect(dispatchSpy).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: checkinTrainingParticipant.type }),
      );
    });

    const round = {
      id: 'r1',
      roundNumber: 1,
      status: 'OPEN',
      matches: [],
    } as unknown as TrainingRoundDto;

    it('registers the admin, then goes to the player page once checked in', () => {
      const { fixture, store, dialogMock, routerMock } = adminNotRegistered();
      store.overrideSelector(selectTrainingRounds, [round]);
      store.refreshState();
      dialogMock.open.mockReturnValue({ closed: of('register') });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.playMyMatches();

      expect(dispatchSpy).toHaveBeenCalledWith(
        checkinTrainingParticipant({ sessionCode: '1234', memberId: 'm9' }),
      );
      expect(routerMock.navigate).not.toHaveBeenCalled();

      store.overrideSelector(selectCurrentTrainingSessionData, {
        ...buildSession(),
        participants: [
          ...buildSession().participants,
          { id: 'p9', name: 'Admin', status: 'PRESENT', code: '9999', memberId: 'm9' },
        ],
      });
      store.refreshState();
      fixture.detectChanges();

      expect(routerMock.navigate).toHaveBeenCalledWith(
        ['/player/training/LAITON-2026/0009/session/1234'],
        {
          queryParams: { adminTraining: 'LAITON-2026' },
        },
      );
    });
  });

  describe('« Jouer mes matchs » after registering', () => {
    const checkedIn = {
      ...buildSession(),
      participants: [
        ...buildSession().participants,
        { id: 'p9', name: 'Admin', status: 'PRESENT', code: '9999', memberId: 'm9' },
      ],
    } as TrainingSessionAdminDto;

    function register() {
      const context = setup();
      context.store.overrideSelector(selectCurrentTrainingData, {
        ...buildTraining(),
        members: [...buildTraining().members, ADMIN_MEMBER],
        adminMemberId: 'm9',
      });
      context.store.refreshState();
      context.dialogMock.open.mockReturnValue({ closed: of('register') });
      context.fixture.componentInstance.playMyMatches();
      return context;
    }

    it('stays on the admin page when no round exists yet (the round is launched from here)', () => {
      const { fixture, store, routerMock } = register();

      store.overrideSelector(selectCurrentTrainingSessionData, checkedIn);
      store.refreshState();
      fixture.detectChanges();

      expect(routerMock.navigate).not.toHaveBeenCalled();
    });

    it('forgets the request when the check-in fails: a later registration does not navigate', () => {
      const { fixture, store, routerMock } = register();
      const round = { id: 'r1', roundNumber: 1, status: 'OPEN', matches: [] };
      store.overrideSelector(selectCheckinTrainingParticipantError, 'boom');
      store.refreshState();
      fixture.detectChanges();

      store.overrideSelector(selectTrainingRounds, [round] as unknown as TrainingRoundDto[]);
      store.overrideSelector(selectCurrentTrainingSessionData, checkedIn);
      store.refreshState();
      fixture.detectChanges();

      expect(routerMock.navigate).not.toHaveBeenCalled();
    });
  });

  describe('« Retirer un joueur » and fixed teams', () => {
    it('locks the players of an active fixed team in the popup', () => {
      const { fixture, store, dialogMock } = setup();
      store.overrideSelector(selectCurrentTrainingSessionData, {
        ...buildSession(),
        teams: [
          { id: 'tm1', kind: 'FIXED', name: null, members: [{ id: 'p1', name: 'Jean Dubois' }] },
        ],
      } as unknown as TrainingSessionAdminDto);
      store.refreshState();
      fixture.detectChanges();
      dialogMock.open.mockReturnValue({ closed: of(undefined) });

      fixture.componentInstance.removePlayer();

      expect(dialogMock.open.mock.calls[0][1].data.lockedIds).toEqual(['p1']);
    });
  });

  describe('nouveau round', () => {
    const generate = generateTrainingRound({ sessionCode: '1234' });

    it('demande confirmation avant de générer un round', () => {
      const { fixture, store, dialogMock } = setup();
      dialogMock.open.mockReturnValue({ closed: of(true) });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.generateRound();

      expect(dialogMock.open.mock.calls[0][0]).toBe(ConfirmationPopupComponent);
      expect(dialogMock.open.mock.calls[0][1].data.title).toBe('Générer un nouveau round ?');
      expect(dispatchSpy).toHaveBeenCalledWith(generate);
    });

    it('ne génère rien quand l’admin annule', () => {
      const { fixture, store, dialogMock } = setup();
      dialogMock.open.mockReturnValue({ closed: of(false) });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.generateRound();

      expect(dispatchSpy).not.toHaveBeenCalledWith(generate);
    });

    const OPT_OUT_KEY = skipRoundConfirmationKey('training', '1234');

    it('génère directement quand l’admin ne veut plus être sollicité pour cette séance', () => {
      const { fixture, store, dialogMock } = setup({
        localStorageData: { [OPT_OUT_KEY]: Date.now() },
      });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.generateRound();

      expect(dialogMock.open).not.toHaveBeenCalled();
      expect(dispatchSpy).toHaveBeenCalledWith(generate);
    });

    it('demande encore quand seul un tournoi de même code a été désactivé', () => {
      const { fixture, dialogMock } = setup({
        localStorageData: { [skipRoundConfirmationKey('tournament', '1234')]: Date.now() },
      });
      dialogMock.open.mockReturnValue({ closed: of(false) });

      fixture.componentInstance.generateRound();

      expect(dialogMock.open).toHaveBeenCalledTimes(1);
    });

    it('retient le choix « ne plus demander » de cette séance sous sa propre clé', () => {
      const now = Date.UTC(2026, 10, 27, 12);
      vi.spyOn(Date, 'now').mockReturnValue(now);
      const { fixture, store, dialogMock } = setup();
      dialogMock.open.mockReturnValue({ closed: of(true) });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.generateRound();
      dialogMock.open.mock.calls[0][1].data.onDontAskAgain();

      expect(dispatchSpy).toHaveBeenCalledWith(
        setLocalStorageData({ key: OPT_OUT_KEY, value: now }),
      );
      vi.restoreAllMocks();
    });

    it('oublie le choix une fois la séance clôturée', () => {
      const { fixture, store } = setup({ localStorageData: { [OPT_OUT_KEY]: Date.now() } });
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      expect(dispatchSpy).not.toHaveBeenCalledWith(removeLocalStorageData({ key: OPT_OUT_KEY }));

      store.overrideSelector(selectCurrentTrainingSessionData, {
        ...buildSession(),
        status: 'CLOSED',
      });
      store.refreshState();
      fixture.detectChanges();

      expect(dispatchSpy).toHaveBeenCalledWith(removeLocalStorageData({ key: OPT_OUT_KEY }));
    });

    it('ne fait rien pendant la génération d’un round', () => {
      const { fixture, store, dialogMock } = setup({ generateLoading: true });
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      fixture.componentInstance.generateRound();

      expect(dialogMock.open).not.toHaveBeenCalled();
      expect(dispatchSpy).not.toHaveBeenCalledWith(generate);
    });
  });

  it('ne montre « Matchs à valider » que tant que la séance est ouverte', () => {
    const { fixture, store } = setup();
    const labels = () => fixture.componentInstance.headerInfos().map((info) => info.label);
    expect(labels()).toContain('Matchs à valider');

    for (const status of ['CLOSED', 'CANCELLED'] as const) {
      store.overrideSelector(selectCurrentTrainingSessionData, { ...buildSession(), status });
      store.refreshState();
      fixture.detectChanges();

      expect(labels()).not.toContain('Matchs à valider');
    }
  });

  it('ouvre la popup de check-in avec le code de la séance', () => {
    const { fixture, dialogMock } = setup();

    fixture.componentInstance.openCheckin();

    expect(dialogMock.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ data: { sessionCode: '1234', mobile: false } }),
    );
  });

  it('recharge la séance quand un resync est demandé (reconnexion, retour au premier plan)', () => {
    const { store, actions$ } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    actions$.next(resyncRequested());

    expect(dispatchSpy).toHaveBeenCalledWith(
      connectTrainingSessionAdministrator({ sessionCode: '1234' }),
    );
  });

  it('ouvre les matchs de l’admin joueur inscrit à la séance', () => {
    const { fixture, store, routerMock } = setup();

    store.overrideSelector(selectCurrentTrainingData, { ...buildTraining(), adminMemberId: 'm1' });
    store.refreshState();
    fixture.detectChanges();
    fixture.componentInstance.playMyMatches();

    expect(routerMock.navigate).toHaveBeenCalledWith(
      ['/player/training/LAITON-2026/0001/session/1234'],
      {
        queryParams: { adminTraining: 'LAITON-2026' },
      },
    );
  });

  it('grise « Jouer mes matchs » tant qu’aucun round n’est généré', () => {
    const { fixture, store } = setup();
    const playButton = () =>
      [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll('app-session-actions .button'),
      ].find((button) => button.textContent?.includes('Jouer mes matchs'));

    store.overrideSelector(selectCurrentTrainingData, { ...buildTraining(), adminMemberId: 'm1' });
    store.refreshState();
    fixture.detectChanges();

    expect(playButton()?.getAttribute('aria-disabled')).toBe('true');

    store.overrideSelector(selectTrainingRounds, [
      { id: 'r1', roundNumber: 1, status: 'OPEN' as const, matches: [] },
    ]);
    store.refreshState();
    fixture.detectChanges();

    expect(playButton()?.getAttribute('aria-disabled')).toBe('false');
  });

  it('grise « Jouer mes matchs » une fois le match de l’admin validé, jusqu’au round suivant', () => {
    const { fixture, store } = setup();
    const buildRound = (id: string, roundNumber: number, status: TrainingMatchStatus) => ({
      id,
      roundNumber,
      status: 'OPEN' as const,
      matches: [
        {
          id: `match-${id}`,
          status,
          isBye: false,
          scoreA: 0,
          scoreB: 0,
          teamA: { id: 'tA', kind: 'EPHEMERAL' as const, members: [{ id: 'p3', name: 'Luc' }] },
          teamB: { id: 'tB', kind: 'EPHEMERAL' as const, members: [{ id: 'p1', name: 'Jean' }] },
        },
      ],
    });
    const showRounds = (...rounds: TrainingRoundDto[]) => {
      store.overrideSelector(selectTrainingRounds, rounds);
      store.refreshState();
      fixture.detectChanges();
    };
    const page = fixture.componentInstance;

    store.overrideSelector(selectCurrentTrainingData, { ...buildTraining(), adminMemberId: 'm1' });

    showRounds(buildRound('r1', 1, 'ENDED'));
    expect(page.playMyMatchesDisabled()).toBe(false);

    showRounds(buildRound('r1', 1, 'VALIDATED'));
    expect(page.playMyMatchesDisabled()).toBe(true);

    showRounds(buildRound('r1', 1, 'VALIDATED'), buildRound('r2', 2, 'PENDING'));
    expect(page.playMyMatchesDisabled()).toBe(false);
  });

  describe('clôture de la séance', () => {
    const roundWith = (...statuses: TrainingMatchStatus[]): TrainingRoundDto => ({
      id: 'r1',
      roundNumber: 1,
      status: 'OPEN',
      matches: statuses.map((status, index) => ({
        id: `m${index}`,
        status,
        isBye: false,
        scoreA: 13,
        scoreB: 4,
        teamA: { id: 'tA', kind: 'EPHEMERAL' as const, members: [{ id: 'p3', name: 'Luc' }] },
        teamB: { id: 'tB', kind: 'EPHEMERAL' as const, members: [{ id: 'p1', name: 'Jean' }] },
      })),
    });
    const showRound = (
      { fixture, store }: ReturnType<typeof setup>,
      ...statuses: TrainingMatchStatus[]
    ) => {
      store.overrideSelector(selectTrainingRounds, [roundWith(...statuses)]);
      store.refreshState();
      fixture.detectChanges();
    };

    it('reste possible avec des scores en attente de validation, que le serveur validera', () => {
      const ctx = setup();
      showRound(ctx, 'VALIDATED', 'ENDED');

      expect(ctx.fixture.componentInstance.canCloseSession()).toBe(true);
    });

    it.each(['PENDING', 'ONGOING'] as const)('est bloquée par un match %s', (status) => {
      const ctx = setup();
      showRound(ctx, 'ENDED', status);

      expect(ctx.fixture.componentInstance.canCloseSession()).toBe(false);
    });

    it('prévient dans la confirmation du nombre de scores validés automatiquement', () => {
      const ctx = setup();
      ctx.dialogMock.open.mockReturnValue({ closed: of(false) });
      showRound(ctx, 'ENDED', 'ENDED', 'VALIDATED');

      ctx.fixture.componentInstance.closeSession();

      const points = ctx.dialogMock.open.mock.calls[0][1].data.points;
      expect(points).toContain('2 scores en attente de validation seront validés automatiquement.');
    });

    it('ne parle pas de validation quand aucun score n’attend', () => {
      const ctx = setup();
      ctx.dialogMock.open.mockReturnValue({ closed: of(false) });
      showRound(ctx, 'VALIDATED');

      ctx.fixture.componentInstance.closeSession();

      const { message, points } = ctx.dialogMock.open.mock.calls[0][1].data;
      expect([message, ...points].join(' ')).not.toContain('validation');
    });
  });

  it('ne propose pas « Jouer mes matchs » sans admin joueur présent à la séance', () => {
    const { fixture, store } = setup();

    expect(fixture.componentInstance.adminParticipant()).toBeNull();

    // m2 is the admin player but has not checked in to this session.
    store.overrideSelector(selectCurrentTrainingData, { ...buildTraining(), adminMemberId: 'm2' });
    store.refreshState();
    fixture.detectChanges();

    expect(fixture.componentInstance.adminParticipant()).toBeNull();
  });

  it('ne compte que les participants présents', () => {
    const { fixture } = setup();

    expect(fixture.componentInstance.presentParticipants().length).toBe(1);
  });

  it('renvoie au groupe quand la séance demandée ne se charge pas', () => {
    const { fixture, store, routerMock } = setup();

    store.overrideSelector(selectCurrentTrainingSessionData, null);
    store.overrideSelector(selectCurrentTrainingSessionError, 'Erreur: Session introuvable.');
    store.refreshState();
    fixture.detectChanges();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/LAITON-2026']);
  });

  // A network drop must not throw the admin out of a session already on screen.
  it('reste en place quand la séance est à l’écran et qu’un rafraîchissement échoue', () => {
    const { fixture, store, routerMock } = setup();

    store.overrideSelector(selectCurrentTrainingSessionError, 'Erreur: Connexion impossible.');
    store.refreshState();
    fixture.detectChanges();

    expect(routerMock.navigate).not.toHaveBeenCalled();
  });

  it('renvoie au groupe quand la séance appartient à un autre entraînement', () => {
    const { fixture, store, routerMock } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    store.overrideSelector(selectCurrentTrainingSessionData, {
      ...buildSession(),
      trainingCode: 'AUTRE-CLUB',
    });
    store.refreshState();
    fixture.detectChanges();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/LAITON-2026']);
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        notification: expect.objectContaining({
          message: expect.stringContaining('Séance introuvable pour ce groupe'),
        }),
      }),
    );
  });

  // A player who left mid-match will never validate their score: the session stops there.
  it('nomme le joueur parti qui bloque le round', () => {
    const { fixture, store } = setup();

    store.overrideSelector(selectTrainingRounds, [
      {
        id: 'r1',
        roundNumber: 1,
        status: 'OPEN' as const,
        matches: [
          {
            id: 'm1',
            status: 'ONGOING' as const,
            isBye: false,
            scoreA: 5,
            scoreB: 3,
            teamA: {
              id: 'tA',
              kind: 'EPHEMERAL' as const,
              members: [{ id: 'p1', name: 'Marie Lefèvre' }],
            },
            teamB: {
              id: 'tB',
              kind: 'EPHEMERAL' as const,
              members: [{ id: 'p2', name: 'Denis Lamy' }],
            },
          },
        ],
      },
    ]);
    store.refreshState();
    fixture.detectChanges();

    const reason = fixture.componentInstance.generateBlockedReason();
    expect(reason).toContain('Denis Lamy');
    expect(reason).toContain('Corrigez le score');
    expect(fixture.componentInstance.generateBlockedIsAlert()).toBe(true);
  });

  // Three players with teams of two: no combination forms two teams.
  it('explique qu’aucun match n’est possible avant même le clic', () => {
    const { fixture, store } = setup();
    store.overrideSelector(selectCurrentTrainingSessionData, {
      ...buildSession(),
      playersPerTeam: 2,
      allowedTeamSizes: [2],
      participants: [
        { id: 'p1', name: 'Marie Lefèvre', status: 'PRESENT', code: '4821' },
        { id: 'p2', name: 'Luc Béguin', status: 'PRESENT', code: '4822' },
        { id: 'p3', name: 'Jean Dubois', status: 'PRESENT', code: '4823' },
      ],
    });
    store.refreshState();
    fixture.detectChanges();

    expect(fixture.componentInstance.canGenerateRound()).toBe(false);
    expect(fixture.componentInstance.generateBlockedReason()).toContain(
      "aucun match n'est possible",
    );
    expect(fixture.componentInstance.generateBlockedIsAlert()).toBe(true);
    expect(fixture.componentInstance.nextRoundPreview()).toBeNull();
  });

  it('annonce ce que donnerait le prochain round', () => {
    const { fixture, store } = setup();
    store.overrideSelector(selectCurrentTrainingSessionData, {
      ...buildSession(),
      playersPerTeam: 2,
      allowedTeamSizes: [2],
      participants: [
        { id: 'p1', name: 'Marie Lefèvre', status: 'PRESENT', code: '4821' },
        { id: 'p2', name: 'Luc Béguin', status: 'PRESENT', code: '4822' },
        { id: 'p3', name: 'Jean Dubois', status: 'PRESENT', code: '4823' },
        { id: 'p4', name: 'Claire Ozanne', status: 'PRESENT', code: '4824' },
      ],
    });
    store.refreshState();
    fixture.detectChanges();

    expect(fixture.componentInstance.canGenerateRound()).toBe(true);
    expect(fixture.componentInstance.nextRoundPreview()).toContain('1 match (2v2)');
  });

  it("bloque la génération de round tant que personne n'est inscrit", () => {
    const { fixture, store } = setup();
    store.overrideSelector(selectCurrentTrainingSessionData, {
      ...buildSession(),
      participants: [],
    });
    store.refreshState();
    fixture.detectChanges();

    expect(fixture.componentInstance.canGenerateRound()).toBe(false);
    expect(fixture.componentInstance.generateBlockedReason()).toContain('au moins un joueur');
  });

  it('charge le classement du club à l’ouverture de sa popup', () => {
    const { fixture, store, dialogMock } = setup();
    dialogMock.open.mockReturnValue({ closed: new Subject<void>() });
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    fixture.componentInstance.openClubLeaderboard();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubLeaderboard({ sessionCode: fixture.componentInstance.sessionCode()! }),
    );
    expect(dialogMock.open).toHaveBeenCalledWith(LeaderboardPopup, expect.anything());
  });

  it('marque l’admin dans le classement du club quand il joue la séance', () => {
    const { fixture, store, dialogMock } = setup();
    dialogMock.open.mockReturnValue({ closed: new Subject<void>() });
    store.overrideSelector(selectCurrentTrainingData, { ...buildTraining(), adminMemberId: 'm1' });
    store.refreshState();

    fixture.componentInstance.openClubLeaderboard();

    expect(dialogMock.open).toHaveBeenCalledWith(
      LeaderboardPopup,
      expect.objectContaining({ data: { scope: 'club', highlightedId: 'm1' } }),
    );
  });

  it('ne marque personne dans le classement du club quand l’admin ne joue pas', () => {
    const { fixture, dialogMock } = setup();
    dialogMock.open.mockReturnValue({ closed: new Subject<void>() });

    fixture.componentInstance.openClubLeaderboard();

    expect(dialogMock.open).toHaveBeenCalledWith(
      LeaderboardPopup,
      expect.objectContaining({ data: { scope: 'club', highlightedId: null } }),
    );
  });
});
