import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import { TrainingMemberStats } from './training-member-stats';

function stats(overrides: Partial<TrainingMemberStatsDto> = {}): TrainingMemberStatsDto {
  return {
    memberId: 'member-1',
    name: 'Lucie',
    season: {
      id: '2026-09-01',
      name: 'Saison 2026-2027',
      from: '2026-09-01',
      to: '2027-09-01',
      manual: false,
    },
    seasons: [],
    clubRank: 5,
    clubSize: 12,
    clubTarget: null,
    badges: [
      { key: 'streak', tier: 0, value: 4, next: 5 },
      { key: 'unbeaten', tier: -1, value: 0, next: 1 },
    ],
    sessionsPlayed: 2,
    sessionsTotal: 3,
    played: 29,
    wins: 14,
    losses: 15,
    points: 236,
    pointsAgainst: 246,
    goalAverage: -10,
    bestStreak: 4,
    currentStreak: 1,
    form: [
      { sessionCode: 'S1', date: '2026-09-02', rank: 10, of: 10, wins: 1, losses: 4 },
      { sessionCode: 'S2', date: '2026-09-09', rank: null, of: 11, wins: 0, losses: 0 },
      { sessionCode: 'S3', date: '2026-09-16', rank: 1, of: 11, wins: 2, losses: 1 },
    ],
    partners: [{ memberId: 'member-2', name: 'Julie', played: 3, wins: 3 }],
    opponents: [{ memberId: 'member-3', name: 'Paul', played: 10, wins: 2 }],
    history: [
      {
        sessionCode: 'S3',
        date: '2026-09-16',
        played: 3,
        wins: 2,
        losses: 1,
        goalAverage: 6,
        points: 27,
        rank: 1,
        of: 11,
      },
    ],
    ...overrides,
  };
}

function setup(value: TrainingMemberStatsDto, forPlayer = false) {
  const fixture = TestBed.createComponent(TrainingMemberStats);
  fixture.componentRef.setInput('stats', value);
  fixture.componentRef.setInput('forPlayer', forPlayer);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function text(element: Element | null | undefined): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Text of an element, without its icons (their ligature names). */
function textWithoutIcons(element: Element | null): string {
  const copy = element?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll('app-icon').forEach((icon) => icon.remove());
  return text(copy);
}

function cells(row: Element | null): string[] {
  return Array.from(row?.querySelectorAll('td') ?? []).map(textWithoutIcons);
}

describe('TrainingMemberStats', () => {
  it('the form chart sits in an [appDragScroll] container and keeps one fixed-width bar per session', () => {
    const element = setup(stats());

    const scroller = element.querySelector('.form-scroll');
    expect(scroller?.hasAttribute('appDragScroll')).toBe(true);
    const bars = scroller!.querySelectorAll('.form-bar');
    expect(bars).toHaveLength(3);
    // The bars never shrink: past the width of the card, the container scrolls.
    const style = getComputedStyle(bars[0]);
    expect(style.flexShrink).toBe('0');
    expect(style.flexBasis).toBe('3rem');
  });

  it('shows the swipe hint towards the earlier sessions with « vous », for the player', () => {
    expect(textWithoutIcons(setup(stats(), true).querySelector('.form-hint'))).toBe(
      'Faites glisser le graphique vers la droite pour voir les séances précédentes',
    );
  });

  it('shows the swipe hint with « vous » for the admin', () => {
    expect(textWithoutIcons(setup(stats()).querySelector('.form-hint'))).toBe(
      'Faites glisser le graphique vers la droite pour voir les séances précédentes',
    );
  });

  it('opens the form chart on the latest sessions (scrolled to the end)', async () => {
    const scrollWidth = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(475);
    try {
      const fixture = TestBed.createComponent(TrainingMemberStats);
      fixture.componentRef.setInput('stats', stats());
      await fixture.whenStable();

      const scroller = (fixture.nativeElement as HTMLElement).querySelector('.form-scroll')!;
      expect(scroller.scrollLeft).toBe(475);
    } finally {
      scrollWidth.mockRestore();
    }
  });

  it('shows "abs." for an absent session in the form chart', () => {
    const element = setup(stats());

    const absent = element.querySelectorAll('.form-bar')[1];
    expect(absent.classList).toContain('absent');
    expect(text(absent.querySelector('.form-rank'))).toBe('abs.');
    expect(absent.querySelector('.form-score')).toBeNull();
    const first = element.querySelectorAll('.form-bar')[2];
    expect(first.classList).toContain('first');
    expect(text(first.querySelector('.form-rank'))).toBe('1er/11');
    expect(text(first.querySelector('.form-score'))).toBe('2-1');
    expect(text(first.querySelector('.form-date'))).toBe('16/09');
  });

  it('shows the win rate rounded (14/29 → 48 %)', () => {
    const element = setup(stats());

    const tiles = Array.from(element.querySelectorAll('app-info-tile')).map(
      (tile) => `${text(tile.querySelector('.label'))} ${text(tile.querySelector('.value'))}`,
    );
    expect(tiles).toContain('Victoires 14 / 29 (48 %)');
    expect(tiles).toContain('Rang club 5e / 12');
    expect(tiles).toContain('Séances 2 / 3');
    expect(tiles).toContain('Goal-average -10');
    expect(tiles).toContain('Pts marqués 236 (8,1/m)');
    expect(tiles).toContain('Meilleure série 4 V');
  });

  it('shows « Pas encore assez de matchs ensemble » when a duo list is empty', () => {
    const element = setup(stats({ partners: [] }));

    const [partners, opponents] = Array.from(element.querySelectorAll('.duo-card'));
    expect(text(partners.querySelector('.empty'))).toBe('Pas encore assez de matchs ensemble');
    expect(opponents.querySelector('.empty')).toBeNull();
    expect(cells(opponents.querySelector('tbody tr'))).toEqual(['Paul', '10', '2-8', '20 %']);
  });

  it('titles the duo cards « Mes partenaires » and « Mes adversaires » for the player', () => {
    const admin = setup(stats());
    expect(Array.from(admin.querySelectorAll('.duo-card h2')).map(text)).toEqual([
      'Partenaires',
      'Adversaires',
    ]);

    const player = setup(stats(), true);
    expect(Array.from(player.querySelectorAll('.duo-card h2')).map(text)).toEqual([
      'Mes partenaires',
      'Mes adversaires',
    ]);
  });

  it('shows every badge with the earned count, and the sessions played', () => {
    const element = setup(stats());

    expect(element.querySelectorAll('app-training-badge')).toHaveLength(2);
    expect(text(element.querySelector('.badges-card h2'))).toBe('Badges (1/2)');
    const row = element.querySelector('.history-card tbody tr');
    expect(cells(row).slice(1)).toEqual(['3', '2-1', '+6', '27', '1/11']);
    // The date never wraps: in full on a wide screen, without the century on a phone.
    const date = row?.querySelector('td.col-date time');
    expect(date?.getAttribute('datetime')).toBe('2026-09-16');
    expect(text(date?.querySelector('.date-long') ?? null)).toBe('16/09/2026');
    expect(text(date?.querySelector('.date-short') ?? null)).toBe('16/09/26');
    // Narrower than its table, the card scrolls it instead of letting it overflow.
    expect(
      element.querySelector('.history-card .table-scroll > table.history-table'),
    ).not.toBeNull();
    // The winner of the session gets a crown.
    expect(row?.querySelector('td:last-child app-icon')).not.toBeNull();
  });
});
