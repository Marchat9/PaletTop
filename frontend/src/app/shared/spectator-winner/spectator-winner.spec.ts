import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TeamIdentityView } from 'src/app/models/leaderboard.model';
import { SpectatorWinner } from './spectator-winner';

function render(winners: TeamIdentityView[]): HTMLElement {
  const fixture: ComponentFixture<SpectatorWinner> = TestBed.createComponent(SpectatorWinner);
  fixture.componentRef.setInput('label', 'Vainqueur');
  fixture.componentRef.setInput('winners', winners);
  fixture.componentRef.setInput('summary', '3 V');
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SpectatorWinner', () => {
  it('shows the name alone when the display mode shows nothing else', () => {
    const element = render([{ name: 'Équipe 4' }]);

    expect(element.querySelector('.winner-name')?.textContent).toContain('Équipe 4');
    expect(element.querySelector('app-team-number-badge')).toBeNull();
    expect(element.querySelector('app-team-players')?.textContent?.trim()).toBe('');
  });

  it('shows the players under the name', () => {
    const element = render([{ name: 'Les Fondus', players: ['Ana Morel', 'Bob Petit'] }]);

    expect(element.querySelector('.winner-team')?.textContent).toBe('Les Fondus');
    expect(element.querySelector('app-team-players')?.textContent).toContain('Ana Morel');
  });

  it('shows the number badge with the players', () => {
    const element = render([{ name: 'Les Fondus', number: 4, players: ['Ana Morel'] }]);

    expect(element.querySelector('app-team-number-badge')?.textContent).toContain('4');
    expect(element.querySelector('app-team-players')?.textContent).toContain('Ana Morel');
  });

  it('shows the players only, without name or number, in the players mode', () => {
    const element = render([
      { name: 'Les Fondus', players: ['Ana Morel', 'Bob Petit'], hideName: true },
    ]);

    expect(element.querySelector('.winner-team')).toBeNull();
    expect(element.querySelector('app-team-number-badge')).toBeNull();
    expect(element.querySelector('.winner-name')?.classList).toContain('players-only');
    expect(element.querySelector('app-team-players')?.textContent).toContain('Bob Petit');
  });

  it('lists every team tied for the first place', () => {
    const element = render([{ name: 'A' }, { name: 'B' }]);

    expect(
      Array.from(element.querySelectorAll('.winner-name')).map((el) => el.textContent?.trim()),
    ).toEqual(['A', 'B']);
  });
});
