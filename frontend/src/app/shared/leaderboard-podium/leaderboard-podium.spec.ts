import { TestBed } from '@angular/core/testing';
import { LeaderboardPodium, PodiumStepView } from './leaderboard-podium';

function step(teams: PodiumStepView['teams'], hiddenCount = 0): PodiumStepView {
  return {
    key: 'k',
    place: 1,
    rankLabel: '1',
    teams,
    hiddenCount,
    summary: '3 V',
    isHighlighted: false,
  };
}

function render(steps: PodiumStepView[]): HTMLElement {
  const fixture = TestBed.createComponent(LeaderboardPodium);
  fixture.componentRef.setInput('steps', steps);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('LeaderboardPodium', () => {
  it('shows the name of a team', () => {
    const element = render([step([{ name: 'Les Fondus' }])]);

    expect(element.querySelector('.podium-team-name')?.textContent).toBe('Les Fondus');
    expect(element.querySelector('app-team-number-badge')).toBeNull();
  });

  it('shows the number and the players with the name', () => {
    const element = render([step([{ name: 'Les Fondus', number: 6, players: ['Ana', 'Bob'] }])]);

    expect(element.querySelector('app-team-number-badge')?.textContent).toContain('6');
    expect(element.querySelector('.podium-team-name')?.textContent).toBe('Les Fondus');
    expect(element.querySelector('app-team-players')?.textContent).toContain('Ana');
  });

  it('leaves out name and number when the players name the team', () => {
    const element = render([
      step([{ name: 'Les Fondus', players: ['Ana', 'Bob'], hideName: true }]),
    ]);

    expect(element.querySelector('.podium-team-name')).toBeNull();
    expect(element.querySelector('app-team-number-badge')).toBeNull();
    expect(element.querySelector('.podium-name')?.textContent).toContain('Bob');
  });

  it('counts the tied teams left out', () => {
    const element = render([step([{ name: 'A' }, { name: 'B' }], 2)]);

    expect(element.querySelectorAll('.podium-name')).toHaveLength(2);
    expect(element.querySelector('.podium-more')?.textContent).toContain('+2');
  });
});
