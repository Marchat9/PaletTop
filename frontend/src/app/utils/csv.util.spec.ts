import { TrainingClubRankingDto } from 'src/app/store/training/training.models';
import { clubRankingCsv, toCsv } from './csv.util';

const BOM = '﻿';

function ranking(): TrainingClubRankingDto {
  return {
    seasons: [
      {
        id: '2026-09-01',
        name: 'Saison 2026-2027',
        from: '2026-09-01',
        to: '2027-09-01',
        manual: false,
      },
    ],
    seasonId: '2026-09-01',
    sessionCount: 8,
    lastSessionDate: '2026-10-21',
    entries: [
      member('m1', 'Julie', 18, 16, 239),
      member('m2', 'Paul', 18, 16, 239),
      member('m3', 'Léa', 4, -18, 85),
    ],
  };
}

function member(memberId: string, name: string, wins: number, goalAverage: number, points: number) {
  return {
    memberId,
    name,
    wins,
    losses: 11,
    points,
    pointsAgainst: points - goalAverage,
    goalAverage,
    sessionsPlayed: 8,
  };
}

describe('toCsv', () => {
  it('starts with a BOM and uses ;', () => {
    expect(toCsv(['a', 'b'], [[1, 'x']])).toBe(`${BOM}a;b\r\n1;x`);
  });

  it('quotes a name with ; and doubles quotes', () => {
    const csv = toCsv(['membre'], [['Le "Grand"; Jo'], ['Ligne\nbrisée'], ['Éloïse']]);
    expect(csv).toBe(`${BOM}membre\r\n"Le ""Grand""; Jo"\r\n"Ligne\nbrisée"\r\nÉloïse`);
  });

  it('neutralises a text cell a spreadsheet would run as a formula, never a number', () => {
    const csv = toCsv(
      ['membre', 'goal_average'],
      [
        ['=HYPERLINK("x")', -4],
        ['+33 Jo', 0],
        ['-Jo', 5],
        ['@SUM(A1)', -12],
        ['\tTab', 1],
        ['\rCR', 1],
      ],
    );
    expect(csv.slice(1).split('\r\n')).toEqual([
      'membre;goal_average',
      `"'=HYPERLINK(""x"")";-4`,
      "'+33 Jo;0",
      "'-Jo;5",
      "'@SUM(A1);-12",
      "'\tTab;1",
      `"'\rCR";1`,
    ]);
  });
});

describe('clubRankingCsv', () => {
  it('club ranking csv header is rang;membre;seances;victoires;defaites;goal_average;points_marques', () => {
    const lines = clubRankingCsv('Palet Club Vannetais', ranking()).content.slice(1).split('\r\n');
    expect(lines[0]).toBe('rang;membre;seances;victoires;defaites;goal_average;points_marques');
  });

  it('club ranking csv keeps tied ranks as 1=', () => {
    const lines = clubRankingCsv('Palet Club Vannetais', ranking()).content.slice(1).split('\r\n');
    expect(lines.slice(1)).toEqual([
      '1=;Julie;8;18;11;16;239',
      '1=;Paul;8;18;11;16;239',
      '3;Léa;8;4;11;-18;85',
    ]);
  });

  it('names the file after the club and the season', () => {
    expect(clubRankingCsv('Palet Club Vannetais', ranking()).fileName).toBe(
      'classement-palet-club-vannetais-saison-2026-2027.csv',
    );
  });

  it('names the file « toutes-les-seances » for every session', () => {
    const all = { ...ranking(), seasonId: 'all' };
    expect(clubRankingCsv('Palet Club Vannetais', all).fileName).toBe(
      'classement-palet-club-vannetais-toutes-les-seances.csv',
    );
  });
});
