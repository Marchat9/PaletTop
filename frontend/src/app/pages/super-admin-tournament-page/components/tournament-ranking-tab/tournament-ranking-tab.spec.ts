import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TournamentRankingTabComponent } from './tournament-ranking-tab';

describe('TournamentRankingTabComponent', () => {
  it('tournament-ranking-tab shows the empty label when ranking is empty and plan is null', () => {
    TestBed.configureTestingModule({ imports: [TournamentRankingTabComponent] });
    const fixture = TestBed.createComponent(TournamentRankingTabComponent);
    fixture.componentRef.setInput('ranking', { ranking: [], plan: null });
    fixture.componentRef.setInput('scoreCalculation', 'victory_goal_average');
    fixture.componentRef.setInput('competitionMode', 'standard');
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Aucun match joué pour le moment.');
    expect(text).toContain('Aucun tableau final pour le moment.');
  });
});
