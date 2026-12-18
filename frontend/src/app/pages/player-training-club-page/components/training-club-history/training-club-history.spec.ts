import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TrainingClubViewSessionDto } from 'src/app/store/training/training.models';
import { TrainingClubHistory } from './training-club-history';

function session(overrides: Partial<TrainingClubViewSessionDto> = {}): TrainingClubViewSessionDto {
  return {
    code: '123456',
    name: 'Tournoi du jeudi',
    date: '2026-12-17T18:30:00.000Z',
    status: 'CLOSED',
    participantsCount: 8,
    participated: true,
    participantCode: '4821',
    result: { played: 4, wins: 3, losses: 1, rank: 2, of: 8 },
    ...overrides,
  };
}

interface SetupOptions {
  total?: number;
  pageSize?: number;
  isLoadingMore?: boolean;
  loadMoreError?: string | null;
}

function setup(sessions: TrainingClubViewSessionDto[], options: SetupOptions = {}) {
  const fixture = TestBed.createComponent(TrainingClubHistory);
  fixture.componentRef.setInput('sessions', sessions);
  fixture.componentRef.setInput('total', options.total ?? sessions.length);
  fixture.componentRef.setInput('pageSize', options.pageSize ?? 10);
  fixture.componentRef.setInput('isLoadingMore', options.isLoadingMore ?? false);
  fixture.componentRef.setInput('loadMoreError', options.loadMoreError ?? null);
  const ranking: TrainingClubViewSessionDto[] = [];
  const matches: TrainingClubViewSessionDto[] = [];
  let loadMore = 0;
  fixture.componentInstance.ranking.subscribe((value) => ranking.push(value));
  fixture.componentInstance.matches.subscribe((value) => matches.push(value));
  fixture.componentInstance.loadMore.subscribe(() => loadMore++);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return {
    host,
    rows: Array.from(host.querySelectorAll<HTMLElement>('.row')),
    ranking,
    matches,
    loadMoreCount: () => loadMore,
  };
}

function buttonLabelled(parent: HTMLElement, title: string): HTMLElement | undefined {
  return Array.from(parent.querySelectorAll<HTMLElement>('app-button .button')).find((button) =>
    button.textContent?.includes(title),
  );
}

describe('TrainingClubHistory', () => {
  it('shows the played result and the place', () => {
    const { rows } = setup([session()]);

    expect(rows[0].textContent).toContain('Tournoi du jeudi');
    expect(rows[0].querySelector('.chip')?.textContent).toContain('3V - 1D');
    expect(rows[0].querySelector('.chip')?.classList).toContain('win');
    expect(rows[0].textContent).toContain('2e sur 8');
  });

  it('colours a lost session and a drawn one', () => {
    const { rows } = setup([
      session({ result: { played: 4, wins: 1, losses: 3, rank: 6, of: 8 } }),
      session({ result: { played: 4, wins: 2, losses: 2, rank: 4, of: 8 } }),
    ]);

    expect(rows[0].querySelector('.chip')?.classList).toContain('loss');
    expect(rows[1].querySelector('.chip')?.classList).toContain('draw');
  });

  it('labels an unnamed session by its day', () => {
    const { rows } = setup([session({ name: null })]);

    expect(rows[0].querySelector('.label')?.textContent).toContain('jeu. 17/12');
  });

  it('groups the sessions by month', () => {
    const { host } = setup([
      session({ code: 'A', date: '2026-12-17T18:30:00.000Z' }),
      session({ code: 'B', date: '2026-11-20T18:30:00.000Z' }),
    ]);

    const titles = Array.from(host.querySelectorAll('.month-title')).map((title) =>
      title.textContent?.trim(),
    );
    expect(titles).toEqual(['Décembre 2026', 'Novembre 2026']);
  });

  it('greys a session without participation, keeps Classement and hides Mes matchs', () => {
    const { rows } = setup([session({ participated: false, participantCode: null, result: null })]);

    expect(rows[0].classList).toContain('not-played');
    expect(rows[0].textContent).toContain('Pas inscrit');
    expect(buttonLabelled(rows[0], 'Classement')).toBeDefined();
    expect(buttonLabelled(rows[0], 'Mes matchs')).toBeUndefined();
  });

  it('emits ranking and matches with the session', () => {
    const played = session();
    const { rows, ranking, matches } = setup([played]);

    buttonLabelled(rows[0], 'Classement')?.click();
    buttonLabelled(rows[0], 'Mes matchs')?.click();

    expect(ranking).toEqual([played]);
    expect(matches).toEqual([played]);
  });

  it('offers the next page with the remaining count, capped by the page size', () => {
    const { host } = setup([session()], { total: 25, pageSize: 10 });

    expect(buttonLabelled(host, 'Voir 10 séances de plus')).toBeDefined();
    expect(host.querySelector('.shown')?.textContent).toContain('1 séance affichée sur 25');
  });

  it('offers only what is left on the last page', () => {
    const { host } = setup([session(), session({ code: 'B' })], { total: 3, pageSize: 10 });

    expect(buttonLabelled(host, 'Voir 1 séance de plus')).toBeDefined();
  });

  it('hides the button when every session is shown', () => {
    const { host } = setup([session()], { total: 1 });

    expect(host.querySelector('.pager app-button')).toBeNull();
    expect(host.querySelector('.shown')?.textContent).toContain('1 séance affichée sur 1');
  });

  it('emits loadMore from the button', () => {
    const { host, loadMoreCount } = setup([session()], { total: 25 });

    buttonLabelled(host, 'séances de plus')?.click();

    expect(loadMoreCount()).toBe(1);
  });

  it('shows the load more error and keeps the list', () => {
    const { host, rows } = setup([session()], { total: 25, loadMoreError: 'Réseau indisponible' });

    expect(host.querySelector('.pager .error')?.textContent).toContain('Réseau indisponible');
    expect(rows).toHaveLength(1);
  });

  it('does not emit loadMore while loading', () => {
    const { host, loadMoreCount } = setup([session()], { total: 25, isLoadingMore: true });

    buttonLabelled(host, 'séances de plus')?.click();

    expect(loadMoreCount()).toBe(0);
  });
});
