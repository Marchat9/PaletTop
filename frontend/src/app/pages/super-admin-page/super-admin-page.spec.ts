import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { DefaultUrlSerializer, Navigation, Router, UrlTree } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { initialAppSettingsState } from 'src/app/store/app-settings/app-settings.reducer';
import {
  loadSuperAdminSettings,
  resetSetting,
  updateSetting,
} from 'src/app/store/app-settings/app-settings.actions';
import { of } from 'rxjs';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { ConfirmationPopupComponent } from 'src/app/modales/confirmation-popup/confirmation-popup';
import { SuperAdminClubMergePopupComponent } from 'src/app/modales/super-admin-club-merge-popup/super-admin-club-merge-popup';
import { SuperAdminClubRenamePopupComponent } from 'src/app/modales/super-admin-club-rename-popup/super-admin-club-rename-popup';
import { SuperAdminTournamentDeletePopupComponent } from 'src/app/modales/super-admin-tournament-delete-popup/super-admin-tournament-delete-popup';
import { SuperAdminPasswordResetPopupComponent } from 'src/app/modales/super-admin-password-reset-popup/super-admin-password-reset-popup';
import { SuperAdminTournamentStatusPopupComponent } from 'src/app/modales/super-admin-tournament-status-popup/super-admin-tournament-status-popup';
import { SuperAdminClubSummaryDto } from 'src/app/services/super-admin-club.service';
import { SuperAdminTournamentSummaryDto } from 'src/app/services/super-admin-tournament.service';
import { SuperAdminTrainingSummaryDto } from 'src/app/services/super-admin-training.service';
import { loadMetrics } from 'src/app/store/metrics/metrics.actions';
import {
  SuperAdminDashboardDto,
  SuperAdminLiveItemDto,
} from 'src/app/services/super-admin-dashboard.service';
import { loadSuperAdminDashboard } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.actions';
import {
  deleteSuperAdminClubs,
  searchSuperAdminClubs,
} from 'src/app/store/superadmin-clubs/superadmin-clubs.actions';
import {
  deleteSuperAdminTournaments,
  searchSuperAdminTournaments,
} from 'src/app/store/superadmin-tournaments/superadmin-tournaments.actions';
import {
  deleteSuperAdminTrainings,
  searchSuperAdminTrainings,
} from 'src/app/store/superadmin-trainings/superadmin-trainings.actions';
import { clearSuperAdminSession } from 'src/app/store/superadmin/superadmin.actions';
import { SuperAdminPageComponent } from './super-admin-page';

const TOURNAMENT_CRITERIA = {
  page: 1,
  pageSize: 20,
  search: '',
  status: null,
  mode: null,
  sortBy: 'createdAt' as const,
  sortDir: 'DESC' as const,
};

const TRAINING_CRITERIA = {
  page: 1,
  pageSize: 20,
  search: '',
  sortBy: 'createdAt' as const,
  sortDir: 'DESC' as const,
};

const TRAINING: SuperAdminTrainingSummaryDto = {
  id: 'id-training',
  code: 'TRAIN-01',
  name: 'Entraînement du lundi',
  sessionsCount: 2,
  openSessionsCount: 1,
  membersCount: 0,
  validatedMatchesCount: 0,
  lastSessionDate: null,
  createdAt: '2026-08-03T10:00:00.000Z',
};

const CLUB_CRITERIA = {
  page: 1,
  pageSize: 20,
  search: '',
  sortBy: 'name' as const,
  sortDir: 'ASC' as const,
};

const DRAFT_TOURNAMENT: SuperAdminTournamentSummaryDto = {
  id: 'id-draft',
  code: 'DRAFT-01',
  name: 'Tournoi Brouillon',
  status: TournamentStatus.DRAFT,
  competitionMode: 'standard',
  date: '2026-08-10',
  teamsCount: 4,
  validatedMatchesCount: 0,
  totalMatchesCount: 0,
  lastActivityAt: null,
  isStale: false,
  createdAt: '2026-08-01T10:00:00.000Z',
};

const ACTIVE_TOURNAMENT: SuperAdminTournamentSummaryDto = {
  id: 'id-active',
  code: 'ACTIVE-01',
  name: 'Tournoi Actif',
  status: TournamentStatus.ACTIVE,
  competitionMode: 'standard',
  date: '2026-08-10',
  teamsCount: 6,
  validatedMatchesCount: 0,
  totalMatchesCount: 0,
  lastActivityAt: null,
  isStale: false,
  createdAt: '2026-08-02T10:00:00.000Z',
};

const CLUB_WITH_PLAYERS: SuperAdminClubSummaryDto = {
  id: 'id-with-players',
  name: 'Palet Club Nantais',
  playersCount: 3,
};

const CLUB_WITHOUT_PLAYERS: SuperAdminClubSummaryDto = {
  id: 'id-without-players',
  name: 'Saint-Étienne',
  playersCount: 0,
};

const LIVE_TOURNAMENT: SuperAdminLiveItemDto = {
  kind: 'TOURNAMENT',
  id: 'id-active',
  code: 'ACTIVE-01',
  name: 'Tournoi Actif',
  trainingId: null,
  progressLabel: 'Partie 2 · 1/3 matchs validés',
  progressRatio: 1 / 3,
  lastActivityAt: null,
  isStale: false,
};

const LIVE_SESSION: SuperAdminLiveItemDto = {
  kind: 'TRAINING_SESSION',
  id: 'id-session',
  code: 'SESS-01',
  name: 'Entraînement du lundi',
  trainingId: 'id-training',
  progressLabel: 'Manche 1 · 0/2 matchs validés',
  progressRatio: 0,
  lastActivityAt: null,
  isStale: false,
};

const DASHBOARD: SuperAdminDashboardDto = {
  matchesPlayed: 318,
  distinctPlayers: 264,
  staleTournaments: 3,
  live: [LIVE_TOURNAMENT, LIVE_SESSION],
};

const urlSerializer = new DefaultUrlSerializer();

/** The navigation in progress when the page is destroyed. */
function navigationTo(url: string): Navigation {
  const tree = urlSerializer.parse(url);
  return { finalUrl: tree, extractedUrl: tree } as Navigation;
}

function setup(
  password: string | null = 'secret',
  tournamentItems: SuperAdminTournamentSummaryDto[] = [DRAFT_TOURNAMENT, ACTIVE_TOURNAMENT],
  clubItems: SuperAdminClubSummaryDto[] = [CLUB_WITH_PLAYERS, CLUB_WITHOUT_PLAYERS],
  closedValue: unknown = true,
) {
  const routerMock = {
    navigate: vi.fn(),
    currentNavigation: vi.fn<() => Navigation | null>().mockReturnValue(null),
    serializeUrl: (tree: UrlTree) => urlSerializer.serialize(tree),
  };
  const dialogMock = { open: vi.fn().mockReturnValue({ closed: of(closedValue) }) };

  TestBed.configureTestingModule({
    imports: [SuperAdminPageComponent],
    providers: [
      { provide: Router, useValue: routerMock },
      { provide: Dialog, useValue: dialogMock },
      provideMockStore({
        initialState: {
          appSettings: initialAppSettingsState,
          superadmin: { authentication: { data: password, isLoading: false, error: null } },
          metrics: { data: null, isLoading: false, error: null },
          superAdminDashboard: { data: DASHBOARD, isLoading: false, error: null },
          superAdminTournaments: {
            list: {
              items: tournamentItems,
              total: tournamentItems.length,
              criteria: TOURNAMENT_CRITERIA,
              isLoading: false,
              error: null,
            },
            deleteRequest: { isLoading: false, error: null },
            statusChangeRequest: { isLoading: false, error: null },
            passwordResetRequest: { isLoading: false, error: null },
          },
          superAdminTrainings: {
            list: {
              items: [TRAINING],
              total: 1,
              criteria: TRAINING_CRITERIA,
              isLoading: false,
              error: null,
            },
            deleteRequest: { isLoading: false, error: null },
            passwordResetRequest: { isLoading: false, error: null },
          },
          superAdminClubs: {
            list: {
              items: clubItems,
              total: clubItems.length,
              criteria: CLUB_CRITERIA,
              isLoading: false,
              error: null,
            },
            renameRequest: { isLoading: false, error: null },
            deleteRequest: { isLoading: false, error: null },
            mergeRequest: { isLoading: false, error: null },
          },
        },
      }),
    ],
  });

  const store = TestBed.inject(MockStore);
  vi.spyOn(store, 'dispatch');

  const fixture = TestBed.createComponent(SuperAdminPageComponent);
  fixture.detectChanges();
  return { fixture, routerMock, dialogMock, store };
}

describe('SuperAdminPageComponent', () => {
  it('redirects to "/" when no password is stored (direct URL access)', () => {
    const { routerMock } = setup(null);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/']);
  });

  it('does not redirect when a password is stored', () => {
    const { routerMock } = setup('secret');
    expect(routerMock.navigate).not.toHaveBeenCalled();
  });

  it('clears the super-admin password when leaving the super-admin area', () => {
    const { fixture, store, routerMock } = setup('secret');
    routerMock.currentNavigation.mockReturnValue(navigationTo('/accueil'));
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.destroy();

    expect(store.dispatch).toHaveBeenCalledWith(clearSuperAdminSession());
  });

  it('clears the super-admin password when destroyed outside of any navigation', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.destroy();

    expect(store.dispatch).toHaveBeenCalledWith(clearSuperAdminSession());
  });

  it('keeps the super-admin password when navigating to a super-admin detail page', () => {
    const { fixture, store, routerMock } = setup('secret');
    routerMock.currentNavigation.mockReturnValue(navigationTo('/super-admin/tournament/id-draft'));
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.destroy();

    expect(store.dispatch).not.toHaveBeenCalledWith(clearSuperAdminSession());
  });

  it('loads metrics and all tables on init', () => {
    const { store } = setup('secret');

    expect(store.dispatch).toHaveBeenCalledWith(loadMetrics());
    expect(store.dispatch).toHaveBeenCalledWith(
      searchSuperAdminTournaments({ criteria: TOURNAMENT_CRITERIA }),
    );
    expect(store.dispatch).toHaveBeenCalledWith(
      searchSuperAdminTrainings({ criteria: TRAINING_CRITERIA }),
    );
    expect(store.dispatch).toHaveBeenCalledWith(searchSuperAdminClubs({ criteria: CLUB_CRITERIA }));
    expect(store.dispatch).toHaveBeenCalledWith(loadSuperAdminSettings());
  });

  it('saves a setting edited in the settings card', () => {
    const { fixture, store } = setup('secret');

    fixture.componentInstance.onSettingSave({ key: 'training_level_history_depth', value: 3 });

    expect(store.dispatch).toHaveBeenCalledWith(
      updateSetting({ key: 'training_level_history_depth', value: 3 }),
    );
  });

  it('resets a setting only once the confirmation popup is accepted', () => {
    const { fixture, store, dialogMock } = setup('secret');

    fixture.componentInstance.onSettingReset('tournament_cleanup');

    expect(dialogMock.open).toHaveBeenCalledWith(ConfirmationPopupComponent, expect.anything());
    expect(store.dispatch).toHaveBeenCalledWith(resetSetting({ key: 'tournament_cleanup' }));
  });

  it('refresh() re-dispatches metrics and all tables using their current criteria', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.refresh();

    expect(store.dispatch).toHaveBeenCalledWith(loadMetrics());
    expect(store.dispatch).toHaveBeenCalledWith(
      searchSuperAdminTournaments({ criteria: TOURNAMENT_CRITERIA }),
    );
    expect(store.dispatch).toHaveBeenCalledWith(
      searchSuperAdminTrainings({ criteria: TRAINING_CRITERIA }),
    );
    expect(store.dispatch).toHaveBeenCalledWith(searchSuperAdminClubs({ criteria: CLUB_CRITERIA }));
  });

  it('loads the dashboard on init and on refresh', () => {
    const { fixture, store } = setup('secret');
    expect(store.dispatch).toHaveBeenCalledWith(loadSuperAdminDashboard());
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.refresh();

    expect(store.dispatch).toHaveBeenCalledWith(loadSuperAdminDashboard());
  });

  it('shows the live banner and the all-time statistic tiles', () => {
    const { fixture } = setup('secret');
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('app-super-admin-live-banner .live-card')).toHaveLength(2);
    const tiles = Array.from(element.querySelectorAll('app-metric-tile')).map((tile) =>
      tile.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(tiles).toEqual(
      expect.arrayContaining(['318Matchs joués', '264Participations', '3Tournois bloqués']),
    );
  });

  it('opens the super-admin page of a live tournament or of the training of a live session', () => {
    const { fixture, routerMock } = setup('secret');

    fixture.componentInstance.onLiveItemSelected(LIVE_TOURNAMENT);
    fixture.componentInstance.onLiveItemSelected(LIVE_SESSION);

    expect(routerMock.navigate).toHaveBeenCalledWith(['/super-admin/tournament', 'id-active']);
    expect(routerMock.navigate).toHaveBeenCalledWith(['/super-admin/training', 'id-training']);
  });

  it('filters the tournament table by status when a stat tile is clicked', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onStatTileClick(TournamentStatus.ACTIVE);

    expect(store.dispatch).toHaveBeenCalledWith(
      searchSuperAdminTournaments({
        criteria: { ...TOURNAMENT_CRITERIA, status: TournamentStatus.ACTIVE, page: 1 },
      }),
    );
  });

  it('dispatches searchSuperAdminTournaments when the tournament table requests a search', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();
    const criteria = { ...TOURNAMENT_CRITERIA, search: 'chandeleur' };

    fixture.componentInstance.onTournamentSearch(criteria);

    expect(store.dispatch).toHaveBeenCalledWith(searchSuperAdminTournaments({ criteria }));
  });

  it('navigates to the tournament detail page on detailRequested', () => {
    const { fixture, routerMock, dialogMock } = setup('secret');

    fixture.componentInstance.onTournamentDetailRequested(DRAFT_TOURNAMENT.id);

    expect(routerMock.navigate).toHaveBeenCalledWith([
      '/super-admin/tournament',
      DRAFT_TOURNAMENT.id,
    ]);
    expect(dialogMock.open).not.toHaveBeenCalled();
  });

  it('opens the password reset popup with id, code, and name', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onTournamentPasswordResetRequested(DRAFT_TOURNAMENT);

    expect(dialogMock.open).toHaveBeenCalledWith(
      SuperAdminPasswordResetPopupComponent,
      expect.objectContaining({
        data: {
          kind: 'tournament',
          id: DRAFT_TOURNAMENT.id,
          code: DRAFT_TOURNAMENT.code,
          name: DRAFT_TOURNAMENT.name,
        },
      }),
    );
  });

  it('deleting a DRAFT tournament opens the plain confirmation popup', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onTournamentDeleteOneRequested(DRAFT_TOURNAMENT);

    expect(dialogMock.open).toHaveBeenCalledWith(ConfirmationPopupComponent, expect.anything());
  });

  it('deleting an ACTIVE tournament opens the reinforced delete popup instead', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onTournamentDeleteOneRequested(ACTIVE_TOURNAMENT);

    expect(dialogMock.open).toHaveBeenCalledWith(
      SuperAdminTournamentDeletePopupComponent,
      expect.objectContaining({
        data: {
          id: ACTIVE_TOURNAMENT.id,
          code: ACTIVE_TOURNAMENT.code,
          name: ACTIVE_TOURNAMENT.name,
        },
      }),
    );
  });

  it('dispatches deleteSuperAdminTournaments when a plain single delete is confirmed', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onTournamentDeleteOneRequested(DRAFT_TOURNAMENT);

    expect(store.dispatch).toHaveBeenCalledWith(
      deleteSuperAdminTournaments({ ids: [DRAFT_TOURNAMENT.id] }),
    );
  });

  it('bulk-deleting a selection with no ACTIVE tournaments shows the plain confirmation message', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onTournamentDeleteSelectionRequested([DRAFT_TOURNAMENT.id]);

    expect(dialogMock.open).toHaveBeenCalledWith(
      ConfirmationPopupComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          message: 'Supprimer les 1 tournois sélectionnés ? Cette action est irréversible.',
        }),
      }),
    );
  });

  it('bulk-deleting a selection that includes an ACTIVE tournament shows the "at least one active" warning', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onTournamentDeleteSelectionRequested([
      DRAFT_TOURNAMENT.id,
      ACTIVE_TOURNAMENT.id,
    ]);

    expect(dialogMock.open).toHaveBeenCalledWith(
      ConfirmationPopupComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          message: expect.stringContaining('dont au moins un tournoi actif'),
        }),
      }),
    );
  });

  it('dispatches deleteSuperAdminTournaments for the selection when confirmed', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onTournamentDeleteSelectionRequested([DRAFT_TOURNAMENT.id]);

    expect(store.dispatch).toHaveBeenCalledWith(
      deleteSuperAdminTournaments({ ids: [DRAFT_TOURNAMENT.id] }),
    );
  });

  it('does not dispatch a bulk delete when the confirmation popup is dismissed', () => {
    const { fixture, store } = setup('secret', undefined, undefined, false);
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onTournamentDeleteSelectionRequested([DRAFT_TOURNAMENT.id]);

    expect(store.dispatch).not.toHaveBeenCalledWith(
      deleteSuperAdminTournaments({ ids: [DRAFT_TOURNAMENT.id] }),
    );
  });

  it('opens the status popup for the requested ids', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onTournamentStatusChangeRequested([
      DRAFT_TOURNAMENT.id,
      ACTIVE_TOURNAMENT.id,
    ]);

    expect(dialogMock.open).toHaveBeenCalledWith(
      SuperAdminTournamentStatusPopupComponent,
      expect.objectContaining({ data: { ids: [DRAFT_TOURNAMENT.id, ACTIVE_TOURNAMENT.id] } }),
    );
  });

  it('dispatches searchSuperAdminTrainings when the training table requests a search', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();
    const criteria = { ...TRAINING_CRITERIA, search: 'lundi' };

    fixture.componentInstance.onTrainingSearch(criteria);

    expect(store.dispatch).toHaveBeenCalledWith(searchSuperAdminTrainings({ criteria }));
  });

  it('navigates from the list to the training page', () => {
    const { fixture, routerMock, dialogMock } = setup('secret');

    fixture.componentInstance.onTrainingDetailRequested(TRAINING.id);

    expect(routerMock.navigate).toHaveBeenCalledWith(['/super-admin/training', TRAINING.id]);
    expect(dialogMock.open).not.toHaveBeenCalled();
  });

  it('opens the password reset popup for a training', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onTrainingPasswordResetRequested(TRAINING);

    expect(dialogMock.open).toHaveBeenCalledWith(
      SuperAdminPasswordResetPopupComponent,
      expect.objectContaining({
        data: { kind: 'training', id: TRAINING.id, code: TRAINING.code, name: TRAINING.name },
      }),
    );
  });

  it('dispatches deleteSuperAdminTrainings for a single training when confirmed', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onTrainingDeleteOneRequested(TRAINING);

    expect(store.dispatch).toHaveBeenCalledWith(deleteSuperAdminTrainings({ ids: [TRAINING.id] }));
  });

  it('dispatches deleteSuperAdminTrainings for the selection when confirmed', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onTrainingDeleteSelectionRequested(['a', 'b']);

    expect(store.dispatch).toHaveBeenCalledWith(deleteSuperAdminTrainings({ ids: ['a', 'b'] }));
  });

  it('does not delete a training when the confirmation popup is dismissed', () => {
    const { fixture, store } = setup('secret', undefined, undefined, false);
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onTrainingDeleteOneRequested(TRAINING);

    expect(store.dispatch).not.toHaveBeenCalled();
  });

  it('dispatches searchSuperAdminClubs when the club table requests a search', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();
    const criteria = { ...CLUB_CRITERIA, search: 'nantes' };

    fixture.componentInstance.onClubSearch(criteria);

    expect(store.dispatch).toHaveBeenCalledWith(searchSuperAdminClubs({ criteria }));
  });

  it('opens the rename popup with the club id and name', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onClubRenameRequested(CLUB_WITH_PLAYERS);

    expect(dialogMock.open).toHaveBeenCalledWith(
      SuperAdminClubRenamePopupComponent,
      expect.objectContaining({
        data: { id: CLUB_WITH_PLAYERS.id, name: CLUB_WITH_PLAYERS.name },
      }),
    );
  });

  it('deleting a club with players attached warns about dissociation in the confirmation message', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onClubDeleteOneRequested(CLUB_WITH_PLAYERS);

    expect(dialogMock.open).toHaveBeenCalledWith(
      ConfirmationPopupComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          message: expect.stringContaining('3 joueur(s) actuellement rattachés seront dissociés'),
        }),
      }),
    );
  });

  it('deleting a club with no players attached uses the "no players" wording instead', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onClubDeleteOneRequested(CLUB_WITHOUT_PLAYERS);

    expect(dialogMock.open).toHaveBeenCalledWith(
      ConfirmationPopupComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          message: expect.stringContaining("Aucun joueur n'y est rattaché"),
        }),
      }),
    );
  });

  it('dispatches deleteSuperAdminClubs for a single club when confirmed', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onClubDeleteOneRequested(CLUB_WITH_PLAYERS);

    expect(store.dispatch).toHaveBeenCalledWith(
      deleteSuperAdminClubs({ ids: [CLUB_WITH_PLAYERS.id] }),
    );
  });

  it('dispatches deleteSuperAdminClubs for the selection when confirmed', () => {
    const { fixture, store } = setup('secret');
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    fixture.componentInstance.onClubDeleteSelectionRequested([
      CLUB_WITH_PLAYERS.id,
      CLUB_WITHOUT_PLAYERS.id,
    ]);

    expect(store.dispatch).toHaveBeenCalledWith(
      deleteSuperAdminClubs({ ids: [CLUB_WITH_PLAYERS.id, CLUB_WITHOUT_PLAYERS.id] }),
    );
  });

  it('opens the merge popup with the two selected clubs', () => {
    const { fixture, dialogMock } = setup('secret');

    fixture.componentInstance.onClubMergeRequested([CLUB_WITH_PLAYERS.id, CLUB_WITHOUT_PLAYERS.id]);

    expect(dialogMock.open).toHaveBeenCalledWith(
      SuperAdminClubMergePopupComponent,
      expect.objectContaining({
        data: { first: CLUB_WITH_PLAYERS, second: CLUB_WITHOUT_PLAYERS },
        panelClass: 'dialog-panel',
        backdropClass: 'dialog-backdrop-light',
      }),
    );
  });

  it('does not open the merge popup when a selected club is missing from the list', () => {
    const { fixture, dialogMock } = setup('secret');
    dialogMock.open.mockClear();

    fixture.componentInstance.onClubMergeRequested([CLUB_WITH_PLAYERS.id, 'unknown-id']);

    expect(dialogMock.open).not.toHaveBeenCalled();
  });
});
