import { describe, expect, it } from 'vitest';
import { GlobalRankingEntry } from 'src/app/models/global-ranking.model';
import { LeaderboardRow } from 'src/app/models/leaderboard.model';
import { TrainingLeaderboardEntryDto } from 'src/app/store/training/training.models';
import {
  FROZEN_LAST_ROUND_NOTICE,
  itemTables,
  leaderboardItems,
  pageRankLabel,
  podiumSteps,
  rowsBelowPodium,
  toClubLeaderboard,
  toSessionLeaderboard,
  toTournamentLeaderboard,
  TRAINING_RANKING_LEGEND,
  VICTORY_RANKING_LEGEND,
} from './leaderboard.util';

function team(rank: number, teamId: string, overrides: Partial<GlobalRankingEntry> = {}) {
  return {
    rank,
    teamId,
    teamNumber: rank,
    teamName: `Équipe ${teamId}`,
    wins: 1,
    pointsFor: 13,
    pointsAgainst: 9,
    goalAverage: 4,
    matchesPlayed: 1,
    tournamentPoints: 3,
    losses: 0,
    ...overrides,
  };
}

function row(
  id: string,
  rank: number,
  rankLabel = String(rank),
  section: string | null = null,
): LeaderboardRow {
  return { id, rank, rankLabel, name: id, cells: [], summary: `${id} stats`, section };
}

function labels(items: ReturnType<typeof leaderboardItems>): string[] {
  return items.map((item) => (item.kind === 'section' ? `# ${item.label}` : item.row.id));
}

describe('toTournamentLeaderboard', () => {
  it('names a team without name after its number', () => {
    const table = toTournamentLeaderboard(
      [team(1, 'A', { teamNumber: 5, teamName: null })],
      'victory_goal_average',
    );

    expect(table.rows[0].name).toBe('Équipe 5');
  });

  it.each(['victory_goal_average', 'victory_best_defeats', 'victory_points_scored'] as const)(
    'affiche V / D / GA / PP-PC avec le signe et la couleur du GA (%s)',
    (scoreCalculation) => {
      const table = toTournamentLeaderboard(
        [
          team(1, 'A', {
            wins: 2,
            losses: 0,
            goalAverage: 8,
            pointsFor: 26,
            pointsAgainst: 18,
          }),
          team(2, 'B', {
            wins: 0,
            losses: 2,
            goalAverage: -8,
            pointsFor: 18,
            pointsAgainst: 26,
          }),
        ],
        scoreCalculation,
      );

      expect(table.nameLabel).toBe('Équipe');
      expect(table.columns.map((column) => column.label)).toEqual(['V', 'D', 'GA', 'PP-PC']);
      expect(table.columns.map((column) => column.title)).toEqual([
        'Victoires',
        'Défaites',
        'Goal average',
        'Points pour - points contre (somme des points marqués - somme des points encaissés)',
      ]);
      expect(table.rows[0].cells).toEqual([
        { value: '2', tone: 'neutral' },
        { value: '0', tone: 'neutral' },
        { value: '+8', tone: 'positive' },
        { value: '26-18', tone: 'neutral' },
      ]);
      expect(table.rows[1].cells[2]).toEqual({ value: '-8', tone: 'negative' });
      expect(table.rows[0].summary).toBe('2 V · 0 D · +8 · 26-18');
      expect(table.legend).toBe(VICTORY_RANKING_LEGEND);
      expect(table.legend).toContain('tirage au sort figé');
    },
  );

  it('affiche les seuls points tournoi, sans légende', () => {
    const table = toTournamentLeaderboard([team(1, 'A')], 'tournament_score');

    expect(table.columns.map((column) => column.label)).toEqual(['Pts Tournoi']);
    expect(table.rows[0].summary).toBe('3 pts');
    expect(table.legend).toBeNull();
  });

  it('garde le rang du serveur et marque les égalités d’un « = »', () => {
    const table = toTournamentLeaderboard(
      [team(1, 'A'), team(1, 'B'), team(3, 'C')],
      'victory_goal_average',
    );

    expect(table.rows.map((entry) => [entry.id, entry.rank, entry.rankLabel])).toEqual([
      ['A', 1, '1='],
      ['B', 1, '1='],
      ['C', 3, '3'],
    ]);
  });

  it('explique le classement figé par la dernière partie, sinon aucun bandeau', () => {
    const frozen = toTournamentLeaderboard(
      [team(1, 'A', { rankedByLastRound: true }), team(2, 'B', { rankedByLastRound: true })],
      'victory_goal_average',
    );
    const aggregate = toTournamentLeaderboard([team(1, 'A'), team(2, 'B')], 'victory_goal_average');

    expect(frozen.notice).toBe(FROZEN_LAST_ROUND_NOTICE);
    expect(aggregate.notice).toBeNull();
  });
});

function sessionEntry(
  participantId: string,
  wins: number,
  goalAverage: number,
  points: number,
): TrainingLeaderboardEntryDto {
  return {
    participantId,
    name: participantId,
    wins,
    losses: 0,
    points,
    pointsAgainst: points - goalAverage,
    goalAverage,
  };
}

describe('toSessionLeaderboard', () => {
  it('session leaderboard shows GA with a sign', () => {
    const table = toSessionLeaderboard([
      sessionEntry('P1', 2, 5, 26),
      sessionEntry('P2', 1, 0, 20),
      sessionEntry('P3', 0, -3, 10),
    ]);

    expect(table.nameLabel).toBe('Joueur');
    expect(table.columns.map((column) => column.label)).toEqual(['V', 'GA', 'Pts']);
    expect(table.columns.map((column) => column.title)).toEqual([
      'Victoires',
      'Goal average',
      'Points marqués',
    ]);
    expect(table.rows.map((entry) => entry.cells[1])).toEqual([
      { value: '+5', tone: 'positive' },
      { value: '0', tone: 'neutral' },
      { value: '-3', tone: 'negative' },
    ]);
    expect(table.rows[0].cells.map((cell) => cell.value)).toEqual(['2', '+5', '26']);
    expect(table.rows[0].summary).toBe('2 V · +5 · 26 pts');
  });

  it('equal wins and points but different GA are not tied', () => {
    const table = toSessionLeaderboard([
      sessionEntry('P1', 2, 6, 26),
      sessionEntry('P2', 2, 2, 26),
    ]);

    expect(table.rows.map((entry) => [entry.id, entry.rankLabel])).toEqual([
      ['P1', '1'],
      ['P2', '2'],
    ]);
  });

  it('equal wins, GA and points share the rank', () => {
    const table = toSessionLeaderboard([
      sessionEntry('P1', 2, 4, 26),
      sessionEntry('P2', 2, 4, 26),
      sessionEntry('P3', 1, 4, 26),
      sessionEntry('P4', 1, 4, 20),
    ]);

    expect(table.rows.map((entry) => [entry.id, entry.rankLabel])).toEqual([
      ['P1', '1='],
      ['P2', '1='],
      ['P3', '3'],
      ['P4', '4'],
    ]);
  });

  it('keeps the order of the server', () => {
    const table = toSessionLeaderboard([
      sessionEntry('P2', 2, 8, 20),
      sessionEntry('P1', 2, 1, 30),
    ]);

    expect(table.rows.map((entry) => entry.id)).toEqual(['P2', 'P1']);
  });
});

describe('toClubLeaderboard', () => {
  it('club leaderboard columns are Séances, V, D, GA, Pts', () => {
    const table = toClubLeaderboard([
      {
        memberId: 'M1',
        name: 'Jean',
        wins: 3,
        losses: 1,
        points: 39,
        pointsAgainst: 30,
        goalAverage: 9,
        sessionsPlayed: 2,
      },
      {
        memberId: 'M2',
        name: 'Marie',
        wins: 1,
        losses: 3,
        points: 30,
        pointsAgainst: 39,
        goalAverage: -9,
        sessionsPlayed: 2,
      },
    ]);

    expect(table.nameLabel).toBe('Membre');
    expect(table.columns.map((column) => column.label)).toEqual([
      'Présences',
      'V',
      'D',
      'GA',
      'Pts',
    ]);
    expect(table.columns[0].shortLabel).toBe('Prés.');
    expect(table.rows[0].cells).toEqual([
      { value: '2', tone: 'neutral' },
      { value: '3', tone: 'neutral' },
      { value: '1', tone: 'neutral' },
      { value: '+9', tone: 'positive' },
      { value: '39', tone: 'neutral' },
    ]);
    expect(table.rows[1].cells[3]).toEqual({ value: '-9', tone: 'negative' });
    expect(table.rows.map((entry) => entry.rankLabel)).toEqual(['1', '2']);
    expect(table.rows[0].summary).toBe('3 V · 1 D · +9 · 39 pts');
    expect(table.legend).toBe(TRAINING_RANKING_LEGEND);
    expect(TRAINING_RANKING_LEGEND).toBe(
      'Classement : victoires, puis goal-average, puis points marqués.',
    );
  });

  it('shares the rank only on equal wins, GA and points', () => {
    const member = (memberId: string, goalAverage: number) => ({
      memberId,
      name: memberId,
      wins: 2,
      losses: 1,
      points: 30,
      pointsAgainst: 30 - goalAverage,
      goalAverage,
      sessionsPlayed: 1,
    });
    const table = toClubLeaderboard([member('M1', 4), member('M2', 4), member('M3', 1)]);

    expect(table.rows.map((entry) => entry.rankLabel)).toEqual(['1=', '1=', '3']);
  });
});

describe('podiumSteps', () => {
  it('dispose les trois premières places dans l’ordre 2 · 1 · 3', () => {
    const steps = podiumSteps([row('A', 1), row('B', 2), row('C', 3), row('D', 4)]);

    expect(steps.map((step) => [step.place, step.teams.map((team) => team.name)])).toEqual([
      [2, ['B']],
      [1, ['A']],
      [3, ['C']],
    ]);
  });

  it('regroupe les ex aequo sur la même marche et saute les places qu’ils occupent', () => {
    const steps = podiumSteps([row('A', 1, '1='), row('B', 1, '1='), row('C', 3), row('D', 4)]);

    expect(steps.map((step) => [step.place, step.rankLabel, step.ids])).toEqual([
      [1, '1=', ['A', 'B']],
      [3, '3', ['C']],
    ]);
  });

  it('garde pour chaque équipe ce que le mode d’affichage ajoute à son nom', () => {
    const steps = podiumSteps([
      {
        ...row('A', 1),
        name: 'Équipe 4',
        number: 4,
        players: ['Ana', 'Bob'],
        hideName: true,
      },
    ]);

    expect(steps[0].teams).toEqual([
      { name: 'Équipe 4', number: 4, players: ['Ana', 'Bob'], hideName: true },
    ]);
  });

  it('n’a qu’une marche quand tout le monde est premier ex aequo', () => {
    const steps = podiumSteps([row('A', 1, '1='), row('B', 1, '1='), row('C', 1, '1=')]);

    expect(steps).toHaveLength(1);
    expect(steps[0].ids).toEqual(['A', 'B', 'C']);
  });

  it('est vide sans classement', () => {
    expect(podiumSteps([])).toEqual([]);
  });
});

describe('rowsBelowPodium', () => {
  it('garde les lignes classées après la 3e place', () => {
    const rows = [row('A', 1, '1='), row('B', 1, '1='), row('C', 3), row('D', 4), row('E', 5)];

    expect(rowsBelowPodium(rows).map((entry) => entry.id)).toEqual(['D', 'E']);
  });
});

describe('sections du classement', () => {
  it('nomme le tableau de chaque équipe d’un tournoi structuré avec le libellé du serveur', () => {
    const table = toTournamentLeaderboard(
      [
        team(1, 'A', { sectionLabel: 'Principale' }),
        team(2, 'B', { sectionLabel: 'Consolante B' }),
        team(3, 'C', { sectionLabel: 'Éliminés en qualifs' }),
        team(4, 'D', { sectionLabel: null }),
      ],
      'victory_goal_average',
    );

    expect(table.rows.map((entry) => entry.section)).toEqual([
      'Principale',
      'Consolante B',
      'Éliminés en qualifs',
      null,
    ]);
  });

  it('n’a pas de section pour un classement unique', () => {
    expect(
      toTournamentLeaderboard([team(1, 'A')], 'victory_goal_average').rows[0].section,
    ).toBeNull();
  });

  it('insère un intertitre avant chaque nouvelle section, sous le podium', () => {
    const rows = [
      row('A', 1, '1', 'Principal'),
      row('B', 2, '2', 'Principal'),
      row('C', 3, '3', 'Principal'),
      row('D', 4, '4', 'Principal'),
      row('E', 5, '5', 'Consolante'),
    ];

    expect(labels(leaderboardItems(rows, true))).toEqual(['# Principal', 'D', '# Consolante', 'E']);
    expect(labels(leaderboardItems(rows, false))[0]).toBe('# Principal');
  });

  it('n’ajoute aucun intertitre sans section', () => {
    expect(labels(leaderboardItems([row('A', 1), row('B', 2)], false))).toEqual(['A', 'B']);
  });

  it('répète l’intertitre en haut d’une page ou d’une colonne qui commence en pleine section', () => {
    const items = leaderboardItems(
      [
        row('A', 1, '1', 'Principal'),
        row('B', 2, '2', 'Principal'),
        row('C', 3, '3', 'Principal'),
        row('D', 4, '4', 'Consolante'),
      ],
      false,
    );

    const page = itemTables(items, 2, 3, 1);
    expect(page.map(labels)).toEqual([['# Suite Principal', 'B', 'C']]);

    const columns = itemTables(items, 0, null, 2);
    expect(columns.map(labels)).toEqual([
      ['# Principal', 'A', 'B'],
      ['# Suite Principal', 'C', '# Consolante', 'D'],
    ]);
  });

  describe('pages d’un classement par tableaux', () => {
    const items = leaderboardItems(
      [
        ...[1, 2, 3, 4, 5, 6, 7, 8].map((rank) =>
          row(`P${rank}`, rank, String(rank), 'Principale'),
        ),
        ...[9, 10, 11].map((rank) => row(`C${rank}`, rank, String(rank), 'Consolante A')),
      ],
      false,
    );
    const pages = (size: number) =>
      [0, size, 2 * size].map((start) =>
        itemTables(items, start, size, 1)
          .flat()
          .map((item) => (item.kind === 'section' ? `# ${item.label}` : item.row.id)),
      );

    it('ouvre chaque page sur l’intitulé de sa section, « Suite » quand elle a commencé avant', () => {
      expect(pages(6)).toEqual([
        ['# Principale', 'P1', 'P2', 'P3', 'P4', 'P5'],
        ['# Suite Principale', 'P6', 'P7', 'P8', '# Consolante A', 'C9', 'C10'],
        ['# Suite Consolante A', 'C11'],
      ]);
    });

    it('ne finit jamais une page sur un intitulé : la page suivante s’ouvre sur lui', () => {
      expect(pages(5)).toEqual([
        ['# Principale', 'P1', 'P2', 'P3', 'P4'],
        ['# Suite Principale', 'P5', 'P6', 'P7', 'P8'],
        ['# Consolante A', 'C9', 'C10', 'C11'],
      ]);
    });
  });
});

describe('pageRankLabel', () => {
  const items = leaderboardItems(
    [row('A', 1), row('B', 2), row('C', 3), row('D', 4), row('E', 5)],
    false,
  );

  it('names the ranks of the page shown', () => {
    expect(pageRankLabel(items, 0, 3)).toBe('Rangs 1 – 3');
    expect(pageRankLabel(items, 3, 3)).toBe('Rangs 4 – 5');
  });

  it('says nothing for an empty page', () => {
    expect(pageRankLabel(items, 10, 3)).toBeNull();
  });
});
