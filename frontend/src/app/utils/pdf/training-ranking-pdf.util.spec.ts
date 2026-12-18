import type { Content, ContentTable } from 'pdfmake/interfaces';
import { TrainingClubRankingDto } from 'src/app/store/training/training.models';
import { TRAINING_RANKING_LEGEND } from 'src/app/utils/leaderboard.util';
import {
  buildClubRankingPdf,
  clubRankingFileName,
  clubRankingSeasonName,
} from './training-ranking-pdf.util';

const EXPORTED_AT = new Date('2026-11-05T10:00:00Z');

function ranking(seasonId = '2026-09-01'): TrainingClubRankingDto {
  return {
    seasons: [
      {
        id: '2026-09-01',
        name: 'Saison 2026-2027',
        from: '2026-09-01',
        to: '2027-09-01',
        manual: false,
      },
      {
        id: '2025-09-01',
        name: 'Saison 2025-2026',
        from: '2025-09-01',
        to: '2026-09-01',
        manual: false,
      },
    ],
    seasonId,
    sessionCount: 8,
    lastSessionDate: '2026-10-21',
    entries: [
      {
        memberId: 'm1',
        name: 'Julie',
        wins: 18,
        losses: 11,
        points: 239,
        pointsAgainst: 223,
        goalAverage: 16,
        sessionsPlayed: 8,
      },
      {
        memberId: 'm2',
        name: 'Paul',
        wins: 18,
        losses: 11,
        points: 239,
        pointsAgainst: 223,
        goalAverage: 16,
        sessionsPlayed: 7,
      },
      {
        memberId: 'm3',
        name: 'Léa',
        wins: 4,
        losses: 8,
        points: 85,
        pointsAgainst: 103,
        goalAverage: -18,
        sessionsPlayed: 3,
      },
    ],
  };
}

function texts(content: Content): string[] {
  return (
    JSON.stringify(content)
      .match(/"text":"[^"]*"/g)
      ?.map((match) => match.slice(8, -1)) ?? []
  );
}

function table(content: Content[]): ContentTable {
  return content.find((block) => (block as ContentTable).table) as ContentTable;
}

describe('buildClubRankingPdf', () => {
  it('gives the statistic columns room for « Séances » on one line', () => {
    const content = buildClubRankingPdf('Palet Club Vannetais', ranking()).content as Content[];
    // « Séances » in bold Roboto at 10 pt measures 38.1 pt: 34 pt made it wrap as « Séance / s ».
    expect(table(content).table.widths).toEqual([22, '*', 40, 40, 40, 40, 40]);
  });

  it('club ranking pdf has no QR code', () => {
    const pdf = buildClubRankingPdf('Palet Club Vannetais', ranking());
    expect(JSON.stringify(pdf.content)).not.toContain('"svg"');
  });

  it('club ranking pdf header shows the club, the season and the export date', () => {
    const shown = texts(
      buildClubRankingPdf('Palet Club Vannetais', ranking(), EXPORTED_AT).content,
    );
    expect(shown).toContain('Palet Club Vannetais');
    expect(shown).toContain('Classement du club · Saison 2026-2027');
    expect(shown).toContain('EXPORTÉ LE');
    expect(shown).toContain('05/11/2026');
    expect(shown).toContain('21/10/2026');
  });

  it('highlights the period, the date and the session count (sessions with a validated match)', () => {
    const shown = texts(buildClubRankingPdf('Palet Club Vannetais', ranking()).content);
    expect(shown).toEqual(
      expect.arrayContaining(['PÉRIODE', 'EXPORTÉ LE', 'DERNIÈRE SÉANCE LE', 'SÉANCES']),
    );
    expect(shown).toContain('du 01/09/2026 au 31/08/2027');
    expect(shown).toContain('8');
    expect(JSON.stringify(buildClubRankingPdf('X', ranking()).content)).not.toContain('→');
  });

  it('leaves the period out when every session is ranked', () => {
    const shown = texts(buildClubRankingPdf('Palet Club Vannetais', ranking('all')).content);
    expect(shown).toContain('Classement du club · Toutes les séances');
    expect(shown).not.toContain('PÉRIODE');
  });

  it('leaves the date and the count out when no session was played', () => {
    const pdf = buildClubRankingPdf('Palet Club Vannetais', {
      ...ranking(),
      sessionCount: 0,
      lastSessionDate: null,
    });
    const shown = texts(pdf.content);
    expect(shown).toContain('EXPORTÉ LE');
    expect(shown).not.toContain('DERNIÈRE SÉANCE LE');
    expect(shown).not.toContain('SÉANCES');
  });

  it('shows neither the date nor the count without a dated session', () => {
    const pdf = buildClubRankingPdf('Palet Club Vannetais', {
      ...ranking(),
      sessionCount: 3,
      lastSessionDate: null,
    });
    const shown = texts(pdf.content);
    expect(shown).toContain('EXPORTÉ LE');
    expect(shown).not.toContain('DERNIÈRE SÉANCE LE');
    expect(shown).not.toContain('SÉANCES');
  });

  it('shows the legend and one table with tied ranks and signed goal average', () => {
    const content = buildClubRankingPdf('Palet Club Vannetais', ranking()).content as Content[];
    expect(texts(content)).toContain(TRAINING_RANKING_LEGEND);
    const body = table(content).table.body as { text: string }[][];
    expect(body[0].map((cell) => cell.text)).toEqual([
      '#',
      'Membre',
      'Séances',
      'V',
      'D',
      'GA',
      'Pts',
    ]);
    expect(body[1].map((cell) => cell.text)).toEqual([
      '1=',
      'Julie',
      '8',
      '18',
      '11',
      '+16',
      '239',
    ]);
    expect(body[3].map((cell) => cell.text)).toEqual(['3', 'Léa', '3', '4', '8', '-18', '85']);
  });
});

describe('clubRankingSeasonName', () => {
  it('is the ranked season, or « Toutes les séances »', () => {
    expect(clubRankingSeasonName(ranking('2025-09-01'))).toBe('Saison 2025-2026');
    expect(clubRankingSeasonName(ranking('all'))).toBe('Toutes les séances');
  });
});

describe('clubRankingFileName', () => {
  it('slugs the club and the season', () => {
    expect(clubRankingFileName('Palet Club Vannetais', 'Saison 2026-2027', 'csv')).toBe(
      'classement-palet-club-vannetais-saison-2026-2027.csv',
    );
    expect(clubRankingFileName('Palet Club Vannetais', 'Toutes les séances', 'pdf')).toBe(
      'classement-palet-club-vannetais-toutes-les-seances.pdf',
    );
  });
});
