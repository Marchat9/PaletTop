import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SuperAdminTournamentTeamRowDto } from 'src/app/services/super-admin-tournament.service';
import { TournamentTeamsTabComponent } from './tournament-teams-tab';

function team(overrides: Partial<SuperAdminTournamentTeamRowDto>): SuperAdminTournamentTeamRowDto {
  return {
    id: 'team-1',
    number: 1,
    name: 'Les Palets',
    code: 'AAA',
    players: [],
    clubs: [],
    played: 0,
    wins: 0,
    losses: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    section: null,
    ...overrides,
  };
}

const TEAMS = [
  team({ id: 'a', name: 'Les Étoiles', players: ['Éloïse Martin', 'Paul'], clubs: ['Nantes'] }),
  team({ id: 'b', name: 'Les Rapides', players: ['Hugo'], clubs: ['Sainte-Hélène'] }),
  team({ id: 'c', name: 'Les Costauds', players: ['Zoé'], clubs: [] }),
];

function setup(teams: SuperAdminTournamentTeamRowDto[]) {
  TestBed.configureTestingModule({ imports: [TournamentTeamsTabComponent] });
  const fixture = TestBed.createComponent(TournamentTeamsTabComponent);
  fixture.componentRef.setInput('teams', teams);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;

  function search(value: string): void {
    fixture.componentInstance.search.set(value);
    fixture.detectChanges();
  }
  function shownTeams(): string[] {
    return [...element.querySelectorAll('tbody td.strong')].map(
      (cell) => cell.textContent?.trim() ?? '',
    );
  }
  function emptyRow(): string | null {
    return element.querySelector('tbody .empty-row')?.textContent?.trim() ?? null;
  }
  return { search, shownTeams, emptyRow };
}

describe('TournamentTeamsTabComponent', () => {
  it('lists every team without a search', () => {
    const tab = setup(TEAMS);

    expect(tab.shownTeams()).toEqual(['Les Étoiles', 'Les Rapides', 'Les Costauds']);
    expect(tab.emptyRow()).toBeNull();
  });

  it('searches team names, players and clubs ignoring accents and case', () => {
    const tab = setup(TEAMS);

    tab.search('ETOILES');
    expect(tab.shownTeams()).toEqual(['Les Étoiles']);

    tab.search('eloise');
    expect(tab.shownTeams()).toEqual(['Les Étoiles']);

    tab.search('  sainte-helene ');
    expect(tab.shownTeams()).toEqual(['Les Rapides']);
  });

  it('tells when no team matches the search', () => {
    const tab = setup(TEAMS);

    tab.search('inconnu');

    expect(tab.shownTeams()).toEqual([]);
    expect(tab.emptyRow()).toBe('Aucune équipe ne correspond à cette recherche.');
  });

  // A draft tournament has no team registered yet.
  it('tells when no team is registered yet', () => {
    const tab = setup([]);

    expect(tab.emptyRow()).toBe('Aucune équipe inscrite pour le moment.');
  });
});
