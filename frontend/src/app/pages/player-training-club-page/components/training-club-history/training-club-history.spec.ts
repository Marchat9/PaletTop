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
    result: { played: 5, wins: 3, losses: 2, rank: 2, of: 8 },
    ...overrides,
  };
}

function setup(sessions: TrainingClubViewSessionDto[]) {
  const fixture = TestBed.createComponent(TrainingClubHistory);
  fixture.componentRef.setInput('sessions', sessions);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return { host, rows: Array.from(host.querySelectorAll<HTMLElement>('.row')) };
}

describe('TrainingClubHistory', () => {
  it('shows one row per session with its label and its result', () => {
    const { rows } = setup([session(), session({ code: '654321', name: null })]);

    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Tournoi du jeudi');
    expect(rows[0].textContent).toContain('3 V · 2 D');
    expect(rows[1].textContent).toContain('jeu. 17/12');
  });

  it('colours the result of a winning session', () => {
    const { rows } = setup([session(), session({ result: { played: 5, wins: 2, losses: 3, rank: 5, of: 8 } })]);

    expect(rows[0].querySelector('.result')?.classList).toContain('positive');
    expect(rows[1].querySelector('.result')?.classList).not.toContain('positive');
  });

  it('greys a session the player did not take part in', () => {
    const { rows } = setup([session({ participated: false, participantCode: null, result: null })]);

    expect(rows[0].classList).toContain('not-played');
    expect(rows[0].textContent).toContain('Pas inscrit');
    expect(rows[0].textContent).not.toContain(' V · ');
  });
});
