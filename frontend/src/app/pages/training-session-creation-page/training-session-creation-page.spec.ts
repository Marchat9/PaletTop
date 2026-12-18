import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  createTrainingSession,
  loadTrainingSessions,
} from 'src/app/store/training/training.session.actions';
import {
  AdminTrainingDto,
  TrainingSessionAdminDto,
  TrainingSessionSummaryDto,
} from 'src/app/store/training/training.models';
import {
  selectCreateTrainingSessionError,
  selectCreateTrainingSessionLoading,
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingData,
  selectCurrentTrainingSessionData,
  selectPreviousTrainingSessionSettings,
  selectTrainingSessions,
} from 'src/app/store/training/training.selectors';
import { TrainingSessionCreationPage } from './training-session-creation-page';

function buildTraining(): AdminTrainingDto {
  return {
    id: 't1',
    code: 'LAITON-2026',
    name: 'Entraînement du jeudi',
    createdAt: new Date().toISOString(),
    members: [
      { id: 'm1', name: 'Jean Dubois', code: '0001' },
      { id: 'm2', name: 'Marie Lefèvre', code: '0002' },
      { id: 'm3', name: 'Luc Béguin', code: '0003' },
    ],
    adminMemberId: null,
  };
}

const previousSummary: TrainingSessionSummaryDto = {
  code: '1111',
  name: null,
  date: new Date('2026-03-05').toISOString(),
  status: 'CLOSED',
  participantsCount: 10,
  countsInStats: true,
};

function buildPreviousSession(): TrainingSessionAdminDto {
  return {
    id: 's0',
    code: '1111',
    name: null,
    trainingCode: 'LAITON-2026',
    date: new Date('2026-03-05').toISOString(),
    status: 'CLOSED',
    playersPerTeam: 3,
    allowedTeamSizes: [2, 3],
    preferTargetTeamSize: true,
    plateCount: 2,
    teamComposition: 'LEARNING',
    avoidSamePartnerConsecutive: false,
    avoidSameOpponentConsecutive: true,
    pointsPerGame: 15,
    createdAt: new Date('2026-03-05').toISOString(),
    participants: [],
    teams: [],
  };
}

function setup(sessions: TrainingSessionSummaryDto[] = [previousSummary]) {
  const activatedRoute = {
    paramMap: of(convertToParamMap({ trainingCode: 'LAITON-2026' })),
  } as unknown as ActivatedRoute;
  const routerMock = { navigate: vi.fn() };

  TestBed.configureTestingModule({
    imports: [TrainingSessionCreationPage],
    providers: [
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Router, useValue: routerMock },
      provideMockStore({
        selectors: [
          { selector: selectCurrentTrainingData, value: buildTraining() },
          {
            selector: selectCurrentTrainingAdminInformations,
            value: { code: 'LAITON-2026', password: 'secret' },
          },
          { selector: selectTrainingSessions, value: sessions },
          { selector: selectPreviousTrainingSessionSettings, value: buildPreviousSession() },
          { selector: selectCurrentTrainingSessionData, value: null },
          { selector: selectCreateTrainingSessionLoading, value: false },
          { selector: selectCreateTrainingSessionError, value: null },
        ],
      }),
    ],
  });

  const fixture = TestBed.createComponent(TrainingSessionCreationPage);
  const store = TestBed.inject(MockStore);
  // Spied before the first cycle: the loading effects start at that very moment.
  const dispatchSpy = vi.spyOn(store, 'dispatch');
  fixture.detectChanges();

  return { fixture, store, routerMock, dispatchSpy };
}

function countLoadSessionsCalls(dispatchSpy: { mock: { calls: unknown[][] } }): number {
  return dispatchSpy.mock.calls.filter(
    (call) => (call[0] as { type?: string })?.type === loadTrainingSessions.type,
  ).length;
}

describe('TrainingSessionCreationPage', () => {
  it('ne recharge pas la liste des séances quand elle revient vide', () => {
    // Regression: the loading effect read the list it feeds. An empty list coming back as a new
    // array, it re-triggered itself on its own response, for ever.
    const { fixture, store, dispatchSpy } = setup([]);

    expect(countLoadSessionsCalls(dispatchSpy)).toBe(1);

    store.overrideSelector(selectTrainingSessions, []);
    store.refreshState();
    fixture.detectChanges();

    expect(countLoadSessionsCalls(dispatchSpy)).toBe(1);
  });

  it('reprend les réglages de la séance précédente à la demande', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;

    expect(component.playersPerTeam()).toBe(2);

    component.reusePreviousSettings();

    expect(component.playersPerTeam()).toBe(3);
    expect(component.allowedTeamSizes()).toEqual([2, 3]);
    expect(component.preferTargetTeamSize()).toBe(true);
    expect(component.plateCount()).toBe(2);
    expect(component.teamComposition()).toBe('LEARNING');
    expect(component.pointsPerGame()).toBe(15);
    expect(component.avoidSamePartnerConsecutive()).toBe(false);
    expect(component.avoidSameOpponentConsecutive()).toBe(true);
    expect(component.settingsReused()).toBe(true);
  });

  it('propose les six tailles de repli, la taille visée verrouillée', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;

    const options = component.teamSizeOptions();
    expect(options.map((option) => option.value)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(options.find((option) => option.value === 2)?.locked).toBe(true);
    expect(options.find((option) => option.value === 3)?.locked).toBe(false);
  });

  it('cache la composition par niveau pour des équipes d’un seul joueur', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;

    expect(component.showComposition()).toBe(true);
    component.playersPerTeam.set(1);
    expect(component.showComposition()).toBe(false);
  });

  // The preview is based on the roster: no participant is checked in at this stage.
  it('annonce ce que donneraient les réglages avec les membres du groupe', () => {
    const { fixture } = setup();
    const component = fixture.componentInstance;

    component.playersPerTeam.set(2);
    component.allowedTeamSizes.set([1]);
    expect(component.rosterPreview()).toContain('Avec vos 3 membres');
    expect(component.rosterPreview()).toContain('2v1');
  });

  // The target size travels with the fallbacks: the form shows it ticked, the payload carries it.
  it('envoie la taille visée avec les tailles de repli', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    const component = fixture.componentInstance;

    component.playersPerTeam.set(3);
    component.allowedTeamSizes.set([1]);
    expect(component.teamSizes()).toEqual([1, 3]);

    component.submit();

    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        configuration: expect.objectContaining({ allowedTeamSizes: [1, 3] }),
      }),
    );
  });

  // The created session is the one that lands in the store: the settings of the previous one have
  // their own slot, so there is nothing to tell apart.
  it('enchaîne sur la séance créée', () => {
    const { fixture, store, routerMock } = setup();
    const component = fixture.componentInstance;

    component.submit();
    store.overrideSelector(selectCurrentTrainingSessionData, {
      ...buildPreviousSession(),
      code: '2222',
    });
    store.refreshState();
    fixture.detectChanges();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/LAITON-2026/session/2222']);
  });

  it('crée la séance avec les valeurs du formulaire', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    const component = fixture.componentInstance;

    component.onDateChange(new Date('2026-03-12'));
    component.pointsPerGame.set(13);
    component.submit();

    expect(dispatchSpy).toHaveBeenCalledWith(
      createTrainingSession({
        trainingCode: 'LAITON-2026',
        configuration: {
          date: new Date('2026-03-12'),
          playersPerTeam: 2,
          allowedTeamSizes: [2, 3],
          preferTargetTeamSize: false,
          plateCount: 10,
          teamComposition: 'RANDOM',
          avoidSamePartnerConsecutive: true,
          avoidSameOpponentConsecutive: true,
          pointsPerGame: 13,
        },
      }),
    );
  });

  describe('nom de la séance', () => {
    it("laisse le bouton actif avec le nom vide et n'envoie aucun nom", () => {
      const { fixture, store } = setup();
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      const component = fixture.componentInstance;

      expect(component.canSubmit()).toBe(true);
      component.submit();

      const action = dispatchSpy.mock.calls[0][0] as unknown as { configuration: object };
      expect('name' in action.configuration).toBe(false);
    });

    it("n'envoie aucun nom quand il ne contient que des espaces", () => {
      const { fixture, store } = setup();
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      const component = fixture.componentInstance;

      component.name.set('   ');
      component.submit();

      const action = dispatchSpy.mock.calls[0][0] as unknown as { configuration: object };
      expect('name' in action.configuration).toBe(false);
    });

    it('envoie le nom saisi, sans ses espaces autour', () => {
      const { fixture, store } = setup();
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      const element = fixture.nativeElement as HTMLElement;

      const input = element.querySelector<HTMLInputElement>('#session-name')!;
      expect(input.getAttribute('maxlength')).toBe('60');
      input.value = '  Tournoi du jeudi ';
      input.dispatchEvent(new Event('input'));
      fixture.componentInstance.submit();

      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          configuration: expect.objectContaining({ name: 'Tournoi du jeudi' }),
        }),
      );
    });

    it('propose la date de la séance comme nom par défaut, et la suit', () => {
      const { fixture } = setup();
      const element = fixture.nativeElement as HTMLElement;

      fixture.componentInstance.date.set('2026-12-18');
      fixture.detectChanges();

      const input = element.querySelector<HTMLInputElement>('#session-name')!;
      expect(input.placeholder).toBe('ven. 18/12');
    });

    it('explique que la date sert de nom par défaut', () => {
      const { fixture } = setup();

      const text = (fixture.nativeElement as HTMLElement).textContent;
      expect(text).toContain('Nom de la séance (facultatif)');
      expect(text).toContain("Sans nom, la séance s'affiche avec sa date.");
    });
  });

  describe('date de la séance', () => {
    function typeDate(fixture: ComponentFixture<TrainingSessionCreationPage>, text: string) {
      const element = fixture.nativeElement as HTMLElement;
      const input = element.querySelector<HTMLInputElement>('app-input-date input')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      return element;
    }

    function inTwoDays(): Date {
      const date = new Date();
      date.setDate(date.getDate() + 2);
      return date;
    }

    function frenchDay(date: Date): string {
      const day = `${date.getDate()}`.padStart(2, '0');
      const month = `${date.getMonth() + 1}`.padStart(2, '0');
      return `${day}/${month}/${date.getFullYear()}`;
    }

    it('effacée au clavier, elle est obligatoire et bloque la création', () => {
      const { fixture, store } = setup();
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      const element = typeDate(fixture, '');

      expect(element.textContent).toContain('Date obligatoire.');
      expect(fixture.componentInstance.canSubmit()).toBe(false);
      fixture.componentInstance.submit();
      expect(dispatchSpy).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: createTrainingSession.type }),
      );
    });

    it('illisible, elle bloque la création au lieu de garder la date précédente', () => {
      const { fixture } = setup();
      typeDate(fixture, frenchDay(inTwoDays()));

      const element = typeDate(fixture, '32/13/2026');

      expect(element.textContent).toContain('Date invalide : utilisez le format jj/mm/aaaa.');
      expect(fixture.componentInstance.canSubmit()).toBe(false);
    });

    it('tapée, elle est celle envoyée', () => {
      const { fixture, store } = setup();
      const dispatchSpy = vi.spyOn(store, 'dispatch');
      const target = inTwoDays();

      typeDate(fixture, frenchDay(target));
      fixture.componentInstance.submit();

      const day = [
        target.getFullYear(),
        `${target.getMonth() + 1}`.padStart(2, '0'),
        `${target.getDate()}`.padStart(2, '0'),
      ].join('-');
      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: createTrainingSession.type,
          configuration: expect.objectContaining({ date: new Date(day) }),
        }),
      );
    });
  });
});
