import { TeamDisplayMode } from 'src/app/models/team-display.model';
import type { ContentColumns, ContentTable } from 'pdfmake/interfaces';
import { GlobalRankingEntry } from 'src/app/models/global-ranking.model';
import { ScoreCalculation } from 'src/app/models/tournament-configuration-detail.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import {
  buildRankingPdf,
  paginateRanking,
  RANKING_FIRST_PAGE_ROWS,
  RANKING_PAGE_ROWS,
  rankingPdfFileName,
} from './ranking-pdf.util';

const APP_URL = 'https://palettop.fr';

function entries(count: number, name = (index: number) => `Equipe ${index}`): GlobalRankingEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    rank: index + 1,
    teamId: `team-${index + 1}`,
    teamNumber: index + 1,
    teamName: name(index + 1),
    wins: 3,
    pointsFor: 39,
    pointsAgainst: 20,
    goalAverage: index === 0 ? 19 : -4,
    matchesPlayed: 3,
    tournamentPoints: 9,
    losses: 1,
  }));
}

function tournament(scoreCalculation: ScoreCalculation): TournamentDto {
  return {
    id: 't1',
    code: 'OPEN',
    name: 'Open 2026',
    date: new Date(),
    configuration: {
      maxTeamCapacity: 256,
      scoreCalculation,
      pointsPerGame: 13,
      rematch: false,
      matchAgainstFullSameClub: false,
      matchAgainstPartialSameClub: false,
      competitionMode: 'standard',
      competitionConfiguration: {},
    },
    status: TournamentStatus.FINISHED,
    teams: [],
    createdAt: new Date().toISOString(),
    tournamentStatus: null,
  };
}

function lastTable(content: unknown[]): ContentTable {
  return content.find(
    (block) => (block as ContentTable).table && content.indexOf(block) > 1,
  ) as ContentTable;
}

describe('paginateRanking', () => {
  it('keeps a short ranking as one full-width column', () => {
    expect(paginateRanking(entries(RANKING_FIRST_PAGE_ROWS), 24)).toEqual([
      [entries(RANKING_FIRST_PAGE_ROWS)],
    ]);
  });

  it('fills the first page left then right, then the next pages with more rows', () => {
    const total = RANKING_FIRST_PAGE_ROWS * 2 + RANKING_PAGE_ROWS + 5;
    const pages = paginateRanking(entries(total), 24);

    expect(pages.map((page) => page.map((column) => column.length))).toEqual([
      [RANKING_FIRST_PAGE_ROWS, RANKING_FIRST_PAGE_ROWS],
      [RANKING_PAGE_ROWS, 5],
    ]);
    expect(pages[0][1][0].rank).toBe(RANKING_FIRST_PAGE_ROWS + 1);
    expect(pages.flat(2)).toHaveLength(total);
  });

  it('gives fewer rows to a column whose team names wrap', () => {
    const longName = () => 'Les Palets Bretons de Saint-Malo et environs';
    const pages = paginateRanking(entries(RANKING_FIRST_PAGE_ROWS * 2, longName), 24);

    expect(pages[0][0].length).toBeLessThan(RANKING_FIRST_PAGE_ROWS);
  });
});

describe('buildRankingPdf', () => {
  it.each(['victory_goal_average', 'victory_best_defeats', 'victory_points_scored'] as const)(
    'shows victories, defeats, a signed goal average and PP-PC with its legend (%s)',
    (scoreCalculation) => {
      const document = buildRankingPdf(tournament(scoreCalculation), entries(3), APP_URL);
      const content = document.content as unknown[];
      const table = lastTable(content);

      expect(table.table.body[0].map((cell) => (cell as { text: string }).text)).toEqual([
        '#',
        'Équipe',
        'V',
        'D',
        'GA',
        'PP-PC',
      ]);
      expect((table.table.body[1][2] as { text: string }).text).toBe('3');
      expect((table.table.body[1][3] as { text: string }).text).toBe('1');
      expect((table.table.body[1][4] as { text: string }).text).toBe('+19');
      expect((table.table.body[1][5] as { text: string }).text).toBe('39-20');
      expect((table.table.body[2][4] as { text: string }).text).toBe('-4');
      expect(JSON.stringify(content[content.length - 1])).toContain(
        'PP-PC = points pour - points contre',
      );
      expect(JSON.stringify(content[content.length - 1])).toContain('tirage au sort figé');
    },
  );

  it('shows only the tournament points column in tournament score mode', () => {
    const table = lastTable(
      buildRankingPdf(tournament('tournament_score'), entries(2), APP_URL).content as unknown[],
    );

    expect(table.table.body[0].map((cell) => (cell as { text: string }).text)).toEqual([
      '#',
      'Équipe',
      'Pts Tournoi',
    ]);
  });

  it('lays a long ranking out in two columns with a page break before each extra page', () => {
    const content = buildRankingPdf(
      tournament('victory_points_scored'),
      entries(RANKING_FIRST_PAGE_ROWS * 2 + 1),
      APP_URL,
    ).content as unknown[];
    const pages = content.filter(
      (block) => (block as ContentColumns).columns && content.indexOf(block) > 1,
    );

    expect(pages).toHaveLength(2);
    expect((pages[1] as ContentColumns & { pageBreak: string }).pageBreak).toBe('before');
  });

  it('names the file after the tournament', () => {
    expect(rankingPdfFileName(tournament('victory_points_scored'))).toBe(
      'classement-open-2026.pdf',
    );
  });
});

describe('ranking PDF player names', () => {
  const team = (id: string, count: number) => ({
    id,
    number: 1,
    name: id,
    players: Array.from({ length: count }, (_, i) => ({ id: `${id}-${i}`, name: `Joueur ${i}` })),
  });

  function withTeams(teamDisplay: TeamDisplayMode): TournamentDto {
    const base = tournament('victory_goal_average');
    return {
      ...base,
      configuration: { ...base.configuration, teamDisplay },
      teams: [team('team-1', 2)],
    };
  }

  it('prints them under the team name', () => {
    const document = buildRankingPdf(withTeams('name_players'), entries(1), APP_URL);
    expect(JSON.stringify(document.content)).toContain('Joueur 0 · Joueur 1');
  });

  it('prints none when the mode shows the team names alone', () => {
    const document = buildRankingPdf(withTeams('name'), entries(1), APP_URL);
    expect(JSON.stringify(document.content)).not.toContain('Joueur 0');
  });

  it('prints the number and the players instead of the name', () => {
    const text = JSON.stringify(
      buildRankingPdf(withTeams('number_players'), entries(1), APP_URL).content,
    );
    expect(text).toContain('N°1');
    expect(text).toContain('Joueur 0 · Joueur 1');
  });

  it('takes the lines of big teams into account to fill the pages', () => {
    const ranking = entries(80);
    const rosters = new Map(
      ranking.map((entry) => [entry.teamId, team(entry.teamId, 12).players.map((p) => p.name)]),
    );
    const pages = paginateRanking(ranking, 18, rosters);

    expect(pages.length).toBeGreaterThan(paginateRanking(ranking, 18).length);
    // A 12-player team takes at least five rows of height.
    pages
      .flat()
      .forEach((column) => expect(column.length * 5).toBeLessThanOrEqual(RANKING_PAGE_ROWS));
    expect(pages.flat(2)).toEqual(ranking);
  });
});
