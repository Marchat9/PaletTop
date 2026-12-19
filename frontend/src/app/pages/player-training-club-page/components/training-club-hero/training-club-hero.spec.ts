import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatTooltip } from '@angular/material/tooltip';
import { describe, expect, it } from 'vitest';
import { TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import { TrainingClubHero } from './training-club-hero';

function stats(overrides: Partial<TrainingMemberStatsDto> = {}): TrainingMemberStatsDto {
  return {
    memberId: 'm1',
    name: 'Lucie',
    season: { id: '2026-09-01', name: 'Saison 2026-2027' },
    clubRank: 2,
    clubSize: 8,
    clubTarget: { rank: 1, wins: 12, goalAverage: 30 },
    sessionsPlayed: 8,
    sessionsTotal: 10,
    played: 39,
    wins: 24,
    losses: 15,
    goalAverage: 42,
    currentStreak: 3,
    form: [
      { sessionCode: 'A', date: '2026-12-01', rank: 1, of: 8, wins: 3, losses: 1 },
      { sessionCode: 'B', date: '2026-12-08', rank: null, of: 8, wins: 0, losses: 0 },
    ],
    history: [{ rank: 3 }, { rank: 2 }],
    ...overrides,
  } as unknown as TrainingMemberStatsDto;
}

function setup(value: TrainingMemberStatsDto | null) {
  const fixture = TestBed.createComponent(TrainingClubHero);
  fixture.componentRef.setInput('clubName', 'Palet Lyon');
  fixture.componentRef.setInput('memberName', 'Lucie');
  fixture.componentRef.setInput('stats', value);
  const opened: true[] = [];
  fixture.componentInstance.openStats.subscribe(() => opened.push(true));
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const tooltip = () =>
    fixture.debugElement.query(By.css('.bar'))?.injector.get(MatTooltip).message ?? null;
  const formTooltip = () =>
    fixture.debugElement.query(By.css('.form-main'))?.injector.get(MatTooltip).message ?? null;
  return { host, opened, tooltip, formTooltip, text: () => host.textContent ?? '' };
}

describe('TrainingClubHero', () => {
  it('shows the rank with the season and the goal sentence', () => {
    const { text } = setup(stats({ wins: 10 }));

    expect(text()).toContain('2e sur 8 · Saison 2026-2027');
    expect(text()).toContain('Plus que 2 victoires pour passer 1er');
  });

  it('says the leader is ahead on goal average rather than 0 wins ahead', () => {
    const { text } = setup(
      stats({ clubRank: 1, wins: 12, clubTarget: { rank: 2, wins: 12, goalAverage: 5 } }),
    );

    expect(text()).toContain('À égalité de victoires avec le 2e, devant au goal-average');
    expect(text()).not.toContain("0 victoire d'avance");
  });

  it('tells the leader how many wins ahead they are', () => {
    const { text } = setup(
      stats({ clubRank: 1, wins: 15, clubTarget: { rank: 2, wins: 12, goalAverage: 5 } }),
    );

    expect(text()).toContain("3 victoires d'avance sur le 2e");
  });

  describe('goal tooltip', () => {
    it('explains the wins compared with the player aimed at', () => {
      const { tooltip } = setup(stats({ wins: 10 }));

      expect(tooltip()).toContain('vous en avez 10, le 1er en a 12');
      expect(tooltip()).toContain("Elle est pleine quand vous l'avez rattrapé");
    });

    it('explains the goal average tie-break when the wins are level', () => {
      const { tooltip } = setup(stats({ wins: 12, goalAverage: 20 }));

      expect(tooltip()).toContain('autant de victoires que le 1er (12)');
      expect(tooltip()).toContain('il vous en manque 10');
    });

    it('tells the leader what the bar compares', () => {
      const { tooltip } = setup(
        stats({ clubRank: 1, wins: 15, clubTarget: { rank: 2, wins: 12, goalAverage: 5 } }),
      );

      expect(tooltip()).toContain('Vous êtes 1er');
      expect(tooltip()).toContain('vous en avez 15, le 2e en a 12');
    });

    it('has no tooltip without a goal', () => {
      const { tooltip } = setup(stats({ clubTarget: null }));

      expect(tooltip()).toBeNull();
    });
  });

  describe('form tooltip', () => {
    it('explains the symbols and the number of sessions shown', () => {
      const { formTooltip } = setup(stats());

      expect(formTooltip()).toContain('Vos 5 dernières séances');
      expect(formTooltip()).toContain('V : plus de victoires que de défaites');
      expect(formTooltip()).toContain("- : vous n'y étiez pas");
    });

    it('covers the badges as well as the label', () => {
      const { host } = setup(stats());

      const main = host.querySelector('.form-main')!;
      expect(main.querySelector('.form-label')).not.toBeNull();
      expect(main.querySelectorAll('.dot').length).toBeGreaterThan(0);
    });

    it('is not there without any session in the form', () => {
      const { host } = setup(stats({ form: [] }));

      expect(host.querySelector('.form-main')).toBeNull();
    });
  });

  it('shows a dash without a rank, and no goal', () => {
    const { host, text } = setup(stats({ clubRank: null }));

    expect(host.querySelector('.rank')?.textContent?.trim()).toBe('-');
    expect(host.querySelector('.goal')).toBeNull();
    expect(text()).not.toContain('Plus que');
  });

  it('hides the goal when there is nobody to compare with', () => {
    const { host } = setup(stats({ clubTarget: null }));

    expect(host.querySelector('.goal')).toBeNull();
  });

  it('draws the form, with an absent session as a dash', () => {
    const { host } = setup(stats());

    const dots = Array.from(host.querySelectorAll('.dot')).map((dot) => dot.textContent?.trim());
    expect(dots).toEqual(['V', '-']);
  });

  it('shows the streak from 2 wins in a row only', () => {
    expect(setup(stats({ currentStreak: 3 })).text()).toContain('3 victoires de suite');
    TestBed.resetTestingModule();
    expect(setup(stats({ currentStreak: 1 })).host.querySelector('.streak')).toBeNull();
  });

  it('shows the four figures', () => {
    const { text } = setup(stats());

    expect(text()).toContain('8');
    expect(text()).toContain('sur 10');
    expect(text()).toContain('62 %');
    expect(text()).toContain('24 sur 39 matchs');
    expect(text()).toContain('+42');
    expect(text()).toContain('2e');
  });

  it('shows the header without figures while the statistics load', () => {
    const { host, text } = setup(null);

    expect(text()).toContain('Lucie');
    expect(host.querySelector('.figures')).toBeNull();
  });

  it('emits openStats from the button', () => {
    const { host, opened } = setup(stats());

    host.querySelector<HTMLElement>('.stats-button .button')?.click();

    expect(opened).toHaveLength(1);
  });
});
