import type { Column, Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { TrainingClubRankingDto } from 'src/app/store/training/training.models';
import { toClubLeaderboard } from 'src/app/utils/leaderboard.util';
import { parisDay } from 'src/app/utils/paris-date.util';
import { seasonPeriodOf } from 'src/app/utils/training-season.util';
import {
  buildPdfFooter,
  PDF_PAGE_MARGINS,
  PDF_STYLES,
  PDF_TABLE_LAYOUT,
  pdfFileSlug,
} from './tournament-pdf.util';

/** `seasonId` of the club ranking over every session of the training. */
const ALL_SESSIONS_ID = 'all';
const ALL_SESSIONS_NAME = 'Toutes les séances';

/** Paper colours (the PDF is always printed light), like the tournament PDFs. */
const ACCENT = '#9c7400';
const MUTED = '#555555';

/**
 * Content width of a statistic column (pdfmake adds the cell padding on top): its widest header,
 * « Séances » in bold Roboto at 10 pt, measures 38.1 pt and must stay on one line.
 */
const STAT_WIDTH = 40;

/** Name of the period ranked: its season, or « Toutes les séances ». */
export function clubRankingSeasonName(ranking: TrainingClubRankingDto): string {
  if (ranking.seasonId === ALL_SESSIONS_ID) {
    return ALL_SESSIONS_NAME;
  }
  return (
    ranking.seasons.find((season) => season.id === ranking.seasonId)?.name ?? ALL_SESSIONS_NAME
  );
}

/** « classement-palet-club-vannetais-saison-2026-2027.pdf » */
export function clubRankingFileName(
  clubName: string,
  seasonName: string,
  extension: 'pdf' | 'csv',
): string {
  return `classement-${pdfFileSlug(clubName)}-${pdfFileSlug(seasonName)}.${extension}`;
}

/** `YYYY-MM-DD` (or a full ISO date) → « 21/10/2026 », read as a calendar day. */
function frenchDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** « 01/09/2026 → 31/08/2027 » → « du 01/09/2026 au 31/08/2027 » (Roboto has no arrow glyph). */
function periodText(period: string): string {
  return `du ${period.replace(' → ', ' au ')}`;
}

/** A small caps label over a bold value, one fact of the header. */
function fact(label: string, value: string): Column {
  return {
    width: 'auto',
    stack: [
      { text: label, fontSize: 7, bold: true, characterSpacing: 1, color: ACCENT },
      { text: value, fontSize: 11, bold: true, margin: [0, 2, 0, 0] },
    ],
  };
}

function header(
  clubName: string,
  seasonName: string,
  period: string | null,
  exportedOn: string,
  lastSessionDate: string | null,
  sessionCount: number,
): Content[] {
  const facts: Column[] = [];
  if (period) {
    facts.push(fact('PÉRIODE', periodText(period)));
  }
  facts.push(fact('EXPORTÉ LE', frenchDate(exportedOn)));
  // Both come from the sessions with a validated match: without a dated one, neither is shown.
  if (lastSessionDate) {
    facts.push(fact('DERNIÈRE SÉANCE LE', frenchDate(lastSessionDate)));
    facts.push(fact('SÉANCES', String(sessionCount)));
  }
  const content: Content[] = [
    {
      text: "PaletTop · Groupe d'entraînement",
      fontSize: 8,
      bold: true,
      characterSpacing: 1,
      color: ACCENT,
    },
    { text: clubName, style: 'title', margin: [0, 2, 0, 2] },
    { text: `Classement du club · ${seasonName}`, fontSize: 10, color: MUTED },
  ];
  if (facts.length > 0) {
    content.push({ columns: facts, columnGap: 24, margin: [0, 10, 0, 0] });
  }
  return content;
}

function rankingTable(ranking: TrainingClubRankingDto): Content {
  const leaderboard = toClubLeaderboard(ranking.entries);
  const headerRow: TableCell[] = [
    { text: '#', style: 'tableHeader' },
    { text: leaderboard.nameLabel, style: 'tableHeader' },
    ...leaderboard.columns.map((column) => ({
      text: column.label,
      style: 'tableHeader',
      alignment: 'right' as const,
    })),
  ];
  const rows: TableCell[][] = leaderboard.rows.map((row) => [
    { text: row.rankLabel, bold: row.rank <= 3 },
    { text: row.name, bold: row.rank <= 3 },
    ...row.cells.map((cell) => ({ text: cell.value, alignment: 'right' as const })),
  ]);

  return {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [22, '*', ...leaderboard.columns.map(() => STAT_WIDTH)],
      body: [headerRow, ...rows],
    },
    layout: PDF_TABLE_LAYOUT,
  };
}

/**
 * A4 club ranking of a training: club header (dated by its latest session with a validated match,
 * with the count of those sessions), the ranking legend, then one table.
 */
export function buildClubRankingPdf(
  clubName: string,
  ranking: TrainingClubRankingDto,
  exportedAt: Date = new Date(),
): TDocumentDefinitions {
  const seasonName = clubRankingSeasonName(ranking);
  return {
    info: { title: `Classement · ${clubName} · ${seasonName}` },
    pageSize: 'A4',
    pageMargins: PDF_PAGE_MARGINS,
    defaultStyle: { fontSize: 10 },
    styles: PDF_STYLES,
    footer: buildPdfFooter(clubName),
    content: [
      ...header(
        clubName,
        seasonName,
        seasonPeriodOf(ranking.seasons, ranking.seasonId),
        parisDay(exportedAt),
        ranking.lastSessionDate,
        ranking.sessionCount,
      ),
      {
        text: toClubLeaderboard(ranking.entries).legend ?? '',
        style: 'legend',
        margin: [0, 12, 0, 8],
      },
      rankingTable(ranking),
    ],
  };
}
