import { TestBed } from '@angular/core/testing';
import {
  SuperAdminDashboardDto,
  SuperAdminLiveItemDto,
} from 'src/app/services/super-admin-dashboard.service';
import { SuperAdminDashboardState } from 'src/app/store/superadmin-dashboard/superadmin-dashboard.reducer';
import { SuperAdminLiveBannerComponent } from './super-admin-live-banner';

const NOW = new Date('2026-11-30T12:00:00.000Z');

const STALE_TOURNAMENT: SuperAdminLiveItemDto = {
  kind: 'TOURNAMENT',
  id: 'tournament-1',
  code: 'ACT1',
  name: "Challenge d'hiver",
  trainingId: null,
  progressLabel: 'Partie 2 · 1/3 matchs validés',
  progressRatio: 1 / 3,
  lastActivityAt: '2026-11-30T11:12:00.000Z',
  isStale: true,
};

const OPEN_SESSION: SuperAdminLiveItemDto = {
  kind: 'TRAINING_SESSION',
  id: 'session-1',
  code: 'SOPEN',
  name: 'Palet Club du Lundi',
  trainingId: 'training-1',
  progressLabel: 'Manche 2 · 1/2 matchs validés',
  progressRatio: 0.5,
  lastActivityAt: '2026-11-30T11:55:00.000Z',
  isStale: false,
};

function dashboardState(
  live: SuperAdminLiveItemDto[],
  overrides: Partial<SuperAdminDashboardState> = {},
): SuperAdminDashboardState {
  const data: SuperAdminDashboardDto = {
    matchesPlayed: 8,
    distinctPlayers: 19,
    staleTournaments: 1,
    live,
  };
  return { data, isLoading: false, error: null, ...overrides };
}

function setup(state: SuperAdminDashboardState) {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  TestBed.configureTestingModule({ imports: [SuperAdminLiveBannerComponent] });
  const fixture = TestBed.createComponent(SuperAdminLiveBannerComponent);
  fixture.componentRef.setInput('dashboard', state);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, element };
}

describe('SuperAdminLiveBannerComponent', () => {
  afterEach(() => vi.useRealTimers());

  it('live banner shows the stale tone', () => {
    const { element } = setup(dashboardState([STALE_TOURNAMENT, OPEN_SESSION]));

    const cards = element.querySelectorAll<HTMLButtonElement>('.live-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].classList).toContain('is-stale');
    expect(cards[0].textContent).toContain("Tournoi · Challenge d'hiver");
    expect(cards[0].textContent).toContain('Aucune activité depuis 48 min');
    expect(cards[0].querySelector('.progress-bar')?.classList).toContain('warning');
    expect(cards[1].classList).not.toContain('is-stale');
    expect(cards[1].textContent).toContain('Entraînement · Palet Club du Lundi');
    expect(cards[1].textContent).toContain('Dernière activité il y a 5 min');
    expect(cards[1].querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe(
      '50',
    );
  });

  it('emits the item of the clicked card', () => {
    const { fixture, element } = setup(dashboardState([STALE_TOURNAMENT, OPEN_SESSION]));
    const selected: SuperAdminLiveItemDto[] = [];
    fixture.componentInstance.itemSelected.subscribe((item) => selected.push(item));

    element.querySelectorAll<HTMLButtonElement>('.live-card')[1].click();

    expect(selected).toEqual([OPEN_SESSION]);
  });

  it('shows the first six cards, then all of them on demand', () => {
    const live = Array.from({ length: 9 }, (_, index) => ({ ...OPEN_SESSION, id: `s-${index}` }));
    const { fixture, element } = setup(dashboardState(live));

    expect(element.querySelectorAll('.live-card')).toHaveLength(6);
    expect(element.textContent).toContain('Voir les 9 en cours');

    fixture.componentInstance.toggleAll();
    fixture.detectChanges();

    expect(element.querySelectorAll('.live-card')).toHaveLength(9);
  });

  it('shows an empty state when nothing is live', () => {
    const { element } = setup(dashboardState([]));

    expect(element.querySelector('.live-card')).toBeNull();
    expect(element.textContent).toContain('Aucun tournoi ni entraînement en cours');
  });

  it('shows the loading error', () => {
    const { element } = setup({ data: null, isLoading: false, error: 'Mot de passe invalide' });

    expect(element.querySelector('.live-error')?.textContent).toContain('Mot de passe invalide');
  });
});
