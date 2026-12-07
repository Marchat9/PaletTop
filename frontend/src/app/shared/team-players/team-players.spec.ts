import { TestBed } from '@angular/core/testing';
import { TeamPlayers } from './team-players';

function render(players: string[] | undefined, stacked = false): HTMLElement {
  const fixture = TestBed.createComponent(TeamPlayers);
  fixture.componentRef.setInput('players', players);
  fixture.componentRef.setInput('stacked', stacked);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const lines = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('.line'), (line) => line.textContent?.trim());

describe('TeamPlayers', () => {
  it('puts the names as entered on one flow', () => {
    expect(render(['Jean Dupont', 'Marie Martin']).textContent?.trim()).toBe(
      'Jean Dupont · Marie Martin',
    );
  });

  it('stacks one player per line, up to four', () => {
    expect(lines(render(['A', 'B', 'C', 'D'], true))).toEqual(['A', 'B', 'C', 'D']);
  });

  it('counts the players left out above four', () => {
    expect(lines(render(['A', 'B', 'C', 'D', 'E', 'F'], true))).toEqual([
      'A',
      'B',
      'C',
      '+ 3 autres',
    ]);
  });

  it('shows nothing without players', () => {
    expect(render([]).textContent?.trim()).toBe('');
    expect(render(undefined, true).textContent?.trim()).toBe('');
  });
});
