import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { connectTrainingAdministrator } from 'src/app/store/training/training.admin.actions';
import { loadTrainingSessions } from 'src/app/store/training/training.session.actions';
import {
  loadClubRanking,
  resumeAutomaticSeasons,
  startManualSeason,
} from 'src/app/store/training/training.stats.actions';
import { ManageTrainingSeasonPopup } from 'src/app/modales/manage-training-season-popup/manage-training-season-popup';
import { AdminTrainingDto, TrainingClubRankingDto } from 'src/app/store/training/training.models';
import {
  selectAddTrainingMemberLoading,
  selectClubRanking,
  selectClubRankingLoading,
  selectCheckinTrainingParticipantLoading,
  selectCloseTrainingSessionLoading,
  selectCreateTrainingSessionLoading,
  selectCreateTrainingTeamLoading,
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingData,
  selectCurrentTrainingIsLoading,
  selectCurrentTrainingRound,
  selectCurrentTrainingSessionData,
  selectCurrentTrainingSessionIsLoading,
  selectDissolveTrainingTeamLoading,
  selectGenerateTrainingRoundLoading,
  selectManageSeasonError,
  selectManageSeasonLoading,
  selectRemoveTrainingMemberLoading,
  selectRemoveTrainingParticipantLoading,
  selectTrainingLeaderboard,
  selectTrainingRounds,
  selectTrainingSessions,
  selectTrainingSessionsIsLoading,
  selectUpdateTrainingLoading,
} from 'src/app/store/training/training.selectors';
import { PdfExportService } from 'src/app/services/pdf-export.service';
import { AdminTrainingPage } from './admin-training-page';

function setup() {
  const activatedRoute = {
    paramMap: of(convertToParamMap({ trainingCode: 'ABCD' })),
  } as unknown as ActivatedRoute;
  const routerMock = { navigate: vi.fn() };
  const pdfExport = { download: vi.fn(() => Promise.resolve()) };

  TestBed.configureTestingModule({
    imports: [AdminTrainingPage],
    providers: [
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Router, useValue: routerMock },
      { provide: PdfExportService, useValue: pdfExport },
      provideMockStore({
        selectors: [
          { selector: selectCurrentTrainingData, value: null },
          {
            selector: selectCurrentTrainingAdminInformations,
            value: { code: 'ABCD', password: 'secret' },
          },
          { selector: selectCurrentTrainingIsLoading, value: true },
          { selector: selectTrainingSessions, value: [] },
          { selector: selectTrainingSessionsIsLoading, value: false },
          { selector: selectCurrentTrainingSessionData, value: null },
          { selector: selectCurrentTrainingSessionIsLoading, value: false },
          { selector: selectTrainingRounds, value: [] },
          { selector: selectCurrentTrainingRound, value: null },
          { selector: selectTrainingLeaderboard, value: [] },
          { selector: selectUpdateTrainingLoading, value: false },
          { selector: selectAddTrainingMemberLoading, value: false },
          { selector: selectRemoveTrainingMemberLoading, value: false },
          { selector: selectCreateTrainingSessionLoading, value: false },
          { selector: selectCloseTrainingSessionLoading, value: false },
          { selector: selectCheckinTrainingParticipantLoading, value: false },
          { selector: selectRemoveTrainingParticipantLoading, value: false },
          { selector: selectCreateTrainingTeamLoading, value: false },
          { selector: selectDissolveTrainingTeamLoading, value: false },
          { selector: selectGenerateTrainingRoundLoading, value: false },
          { selector: selectClubRanking, value: null },
          { selector: selectClubRankingLoading, value: false },
          { selector: selectManageSeasonLoading, value: false },
          { selector: selectManageSeasonError, value: null },
        ],
      }),
    ],
  });

  const fixture = TestBed.createComponent(AdminTrainingPage);
  const store = TestBed.inject(MockStore);
  return { fixture, store, routerMock, pdfExport };
}

describe('AdminTrainingPage', () => {
  it('connects as training administrator using the route code and stored password', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    fixture.detectChanges();

    expect(dispatchSpy).toHaveBeenCalledWith(
      connectTrainingAdministrator({ code: 'ABCD', password: 'secret' }),
    );
  });

  it('shows the most recent session date as the last one, whatever the list order', () => {
    const { fixture, store } = setup();
    store.overrideSelector(selectTrainingSessions, [
      {
        code: '1',
        name: null,
        date: '2026-11-11T18:00:00.000Z',
        status: 'OPEN',
        participantsCount: 0,
      },
      {
        code: '2',
        name: null,
        date: '2026-11-09T18:00:00.000Z',
        status: 'CLOSED',
        participantsCount: 0,
      },
    ]);
    store.refreshState();

    expect(fixture.componentInstance.lastSessionDate()).toBe('2026-11-11T18:00:00.000Z');
  });

  it('loads the sessions and the club ranking once connected', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    store.overrideSelector(selectCurrentTrainingData, training);
    store.refreshState();

    fixture.detectChanges();

    expect(dispatchSpy).toHaveBeenCalledWith(loadTrainingSessions({ trainingCode: 'ABCD' }));
    expect(dispatchSpy).toHaveBeenCalledWith(loadClubRanking({}));
  });

  it('opens the statistics of the first ranked member from the « Statistiques » button', () => {
    const { fixture, store, routerMock } = setup();
    store.overrideSelector(selectCurrentTrainingData, training);
    store.overrideSelector(selectClubRanking, ranking);
    store.refreshState();
    fixture.detectChanges();

    fixture.componentInstance.openMemberStats(null);
    fixture.componentInstance.openMemberStats('M2');

    // The period of the ranking goes along.
    expect(routerMock.navigate.mock.calls).toEqual([
      [['/admin/training/ABCD/stats/M1'], { queryParams: { seasonId: '2026-09-01' } }],
      [['/admin/training/ABCD/stats/M2'], { queryParams: { seasonId: '2026-09-01' } }],
    ]);
  });

  it('opens the statistics over every session when the ranking shows them all', () => {
    const { fixture, store, routerMock } = setup();
    store.overrideSelector(selectCurrentTrainingData, training);
    store.overrideSelector(selectClubRanking, { ...ranking, seasonId: 'all' });
    store.refreshState();
    fixture.detectChanges();

    fixture.componentInstance.openMemberStats('M1');

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/ABCD/stats/M1'], {
      queryParams: { seasonId: 'all' },
    });
  });

  it('dates the club ranking PDF by its latest session with a validated match', async () => {
    const { fixture, store, pdfExport } = setup();
    store.overrideSelector(selectCurrentTrainingData, training);
    store.overrideSelector(selectClubRanking, ranking);
    // Tonight's open session has no validated match yet: it must not date the PDF.
    store.overrideSelector(selectTrainingSessions, [
      {
        code: '1',
        name: null,
        date: '2026-11-29T18:00:00.000Z',
        status: 'OPEN',
        participantsCount: 6,
      },
      {
        code: '2',
        name: null,
        date: '2026-10-21T18:00:00.000Z',
        status: 'CLOSED',
        participantsCount: 8,
      },
    ]);
    store.refreshState();

    await fixture.componentInstance.exportClubRankingPdf();

    const [document] = pdfExport.download.mock.calls[0] as unknown as [{ content: unknown }];
    const content = JSON.stringify(document.content);
    expect(content).toContain('Classement du club · Saison 2026-2027 · au 21/10/2026 · 8 séances');
    expect(content).not.toContain('29/11/2026');
  });

  describe('season popup', () => {
    function openSeasonPopup() {
      const context = setup();
      const { fixture, store } = context;
      store.overrideSelector(selectCurrentTrainingData, training);
      store.overrideSelector(selectClubRanking, ranking);
      store.refreshState();
      fixture.detectChanges();
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      const dialog = TestBed.inject(Dialog);
      fixture.componentInstance.openSeasonSettings();
      fixture.detectChanges();
      const popup = dialog.openDialogs[0].componentInstance as ManageTrainingSeasonPopup;
      const answer = (loading: boolean, error: string | null) => {
        store.overrideSelector(selectManageSeasonLoading, loading);
        store.overrideSelector(selectManageSeasonError, error);
        store.refreshState();
        fixture.detectChanges();
        TestBed.tick();
      };
      return { ...context, dispatchSpy, dialog, popup, answer };
    }

    const input = { startsOn: '2026-09-01', endsOn: null, name: null };

    it('sends the season, keeps the popup open on a refusal and shows it there', () => {
      const { dispatchSpy, dialog, popup, answer } = openSeasonPopup();
      try {
        popup.seasonRequested.emit({ kind: 'manual', input });
        expect(dispatchSpy).toHaveBeenCalledWith(startManualSeason({ input }));

        answer(true, null);
        expect(dialog.openDialogs).toHaveLength(1);

        answer(false, 'Une saison commence déjà à cette date.');
        expect(dialog.openDialogs).toHaveLength(1);
        expect(
          document.querySelector('app-manage-training-season-popup .season-request-error')
            ?.textContent,
        ).toContain('Une saison commence déjà à cette date.');
      } finally {
        dialog.closeAll();
      }
    });

    it('closes the popup once the season went through', () => {
      const { dispatchSpy, dialog, popup, answer } = openSeasonPopup();
      try {
        popup.seasonRequested.emit({ kind: 'automatic' });
        expect(dispatchSpy).toHaveBeenCalledWith(resumeAutomaticSeasons());

        answer(true, null);
        answer(false, null);

        expect(dialog.openDialogs).toHaveLength(0);
      } finally {
        dialog.closeAll();
      }
    });

    it('a refusal left from an earlier opening is not shown in a new popup', () => {
      const { store, fixture } = setup();
      const dialog = TestBed.inject(Dialog);
      try {
        store.overrideSelector(selectCurrentTrainingData, training);
        store.overrideSelector(selectClubRanking, ranking);
        store.overrideSelector(selectManageSeasonError, 'Ancien refus.');
        store.refreshState();
        fixture.detectChanges();

        fixture.componentInstance.openSeasonSettings();
        fixture.detectChanges();
        TestBed.tick();

        expect(dialog.openDialogs).toHaveLength(1);
        expect(document.querySelector('.season-request-error')).toBeNull();
      } finally {
        dialog.closeAll();
      }
    });
  });
});

const training: AdminTrainingDto = {
  id: 'T1',
  code: 'ABCD',
  name: 'Palet Club',
  createdAt: '2026-09-01T10:00:00.000Z',
  members: [],
  adminMemberId: null,
};

const ranking: TrainingClubRankingDto = {
  seasons: [
    { id: '2026-09-01', name: 'Saison 2026-2027', from: '2026-09-01', to: null, manual: false },
  ],
  seasonId: '2026-09-01',
  automatic: true,
  sessionCount: 8,
  lastSessionDate: '2026-10-21',
  entries: [
    {
      memberId: 'M1',
      name: 'Julie',
      wins: 4,
      losses: 1,
      points: 50,
      pointsAgainst: 30,
      goalAverage: 20,
      sessionsPlayed: 2,
    },
  ],
};
