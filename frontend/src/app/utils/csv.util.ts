import { TrainingClubRankingDto } from 'src/app/store/training/training.models';
import { toClubLeaderboard } from 'src/app/utils/leaderboard.util';
import {
  clubRankingFileName,
  clubRankingSeasonName,
} from 'src/app/utils/pdf/training-ranking-pdf.util';

export type CsvCell = string | number;

export interface ExportFile {
  fileName: string;
  content: string;
}

/** Lets Excel read the file as UTF-8 (accents). */
const BOM = '﻿';
/** Excel in French expects `;`, the comma being the decimal separator. */
const SEPARATOR = ';';
const LINE_BREAK = '\r\n';

/** First characters that make a spreadsheet run a text cell as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

function csvField(cell: CsvCell): string {
  // A leading quote keeps a text cell (a member name) as text; numbers stay numbers.
  const value = typeof cell === 'string' && FORMULA_START.test(cell) ? `'${cell}` : String(cell);
  return /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV for a French Excel: BOM, `;` separators, CRLF lines, fields quoted when needed. */
export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvField).join(SEPARATOR));
  return BOM + lines.join(LINE_BREAK);
}

/** Hands a text file to the user as a download. */
export function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

const CLUB_RANKING_HEADERS = [
  'rang',
  'membre',
  'seances',
  'victoires',
  'defaites',
  'goal_average',
  'points_marques',
];

/** Club ranking as a CSV: shared ranks kept as « 1= », goal average as a plain number. */
export function clubRankingCsv(clubName: string, ranking: TrainingClubRankingDto): ExportFile {
  const rows = toClubLeaderboard(ranking.entries).rows;
  const content = toCsv(
    CLUB_RANKING_HEADERS,
    ranking.entries.map((entry, index) => [
      rows[index].rankLabel,
      entry.name,
      entry.sessionsPlayed,
      entry.wins,
      entry.losses,
      entry.goalAverage,
      entry.points,
    ]),
  );
  return {
    fileName: clubRankingFileName(clubName, clubRankingSeasonName(ranking), 'csv'),
    content,
  };
}
