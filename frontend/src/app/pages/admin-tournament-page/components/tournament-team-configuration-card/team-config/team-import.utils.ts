import { environment } from '@environment';
import { isTeamNameTaken, TEAM_NAME_TAKEN } from '../../../../../utils/team-name.util';
import { registrationCapacity } from '../../../../../utils/team-capacity.util';
import { Nullable } from '../../../../../models/nullable.model';
import { TeamConfigCreateTeamPayload } from '../../../../../models/team-config.model';
import { TournamentStatus } from '../../../../../models/tournament-status.enum';
import { TournamentDto } from '../../../../../store/tournament/tournament.models';
import { ParsedTeamRow } from './team-excel.utils';

export type ImportRowStatus = 'ready' | 'warning' | 'ignored';
export type ImportRowFilter = 'all' | ImportRowStatus;

export interface ImportRowView {
  row: ParsedTeamRow;
  status: ImportRowStatus;
  displayName: string;
  /** An importable row without a name: the server gives it one. */
  automaticName: boolean;
}

export interface ImportRowCounts {
  all: number;
  ready: number;
  warning: number;
  ignored: number;
  importable: number;
}

export interface ImportCapacity {
  existing: number;
  importable: number;
  max: number;
  after: number;
  remaining: number;
  exceeds: boolean;
}

const STATUS_ORDER: Record<ImportRowStatus, number> = { ignored: 0, warning: 1, ready: 2 };

function statusOf(row: ParsedTeamRow): ImportRowStatus {
  if (row.errors.length > 0) {
    return 'ignored';
  }
  return row.warnings.length > 0 ? 'warning' : 'ready';
}

/**
 * Puts in error the rows whose name the server would refuse: already used by a team of the
 * tournament, or by an earlier importable row of the file.
 */
export function flagTakenNames(
  rows: ParsedTeamRow[],
  existingTeamNames: string[],
): ParsedTeamRow[] {
  const fileNames: string[] = [];
  return rows.map((row) => {
    if (!row.name || row.errors.length > 0) {
      return row;
    }
    if (isTeamNameTaken(row.name, existingTeamNames)) {
      return { ...row, errors: [TEAM_NAME_TAKEN] };
    }
    if (isTeamNameTaken(row.name, fileNames)) {
      return { ...row, errors: ['Ce nom figure déjà plus haut dans le fichier.'] };
    }
    fileNames.push(row.name);
    return row;
  });
}

export function classifyImportRows(rows: ParsedTeamRow[]): ImportRowView[] {
  const views = rows.map((row): ImportRowView => {
    const status = statusOf(row);
    const automaticName = !row.name && status !== 'ignored';
    const unnamed = automaticName ? 'Nom auto-généré' : `Ligne ${row.rowIndex}`;
    return { row, status, displayName: row.name || unnamed, automaticName };
  });

  return views.sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.row.rowIndex - b.row.rowIndex,
  );
}

export function filterImportRows(views: ImportRowView[], filter: ImportRowFilter): ImportRowView[] {
  return filter === 'all' ? views : views.filter((view) => view.status === filter);
}

export function countImportRows(views: ImportRowView[]): ImportRowCounts {
  const ready = views.filter((v) => v.status === 'ready').length;
  const warning = views.filter((v) => v.status === 'warning').length;
  const ignored = views.filter((v) => v.status === 'ignored').length;
  return { all: views.length, ready, warning, ignored, importable: ready + warning };
}

export function toImportPayload(rows: ParsedTeamRow[]): TeamConfigCreateTeamPayload[] {
  return rows
    .filter((row) => row.errors.length === 0)
    .map((row) => ({ name: row.name, players: row.players }));
}

export function computeImportCapacity(
  existing: number,
  importable: number,
  max: number,
): ImportCapacity {
  const effectiveMax = max > 0 ? max : environment.tournamentConfiguration.maxTeamCapacity.max;
  const after = existing + importable;
  return {
    existing,
    importable,
    max: effectiveMax,
    after,
    remaining: Math.max(0, effectiveMax - existing),
    exceeds: after > effectiveMax,
  };
}

const plural = (count: number, singular: string, pluralForm: string): string =>
  `${count} ${count > 1 ? pluralForm : singular}`;

export function buildImportBlockReason(
  counts: ImportRowCounts,
  capacity: ImportCapacity,
): Nullable<string> {
  if (counts.importable === 0) {
    return 'Aucune équipe à importer.';
  }
  if (capacity.exceeds) {
    const toImport = plural(counts.importable, 'équipe à importer', 'équipes à importer');
    const places = plural(capacity.remaining, 'place restante', 'places restantes');
    return `${toImport}, ${places} (${capacity.existing} / ${capacity.max}).`;
  }
  return null;
}

export function pickImportFile(files: ArrayLike<File>, acceptedExtensions: string): Nullable<File> {
  const extensions = acceptedExtensions
    .split(',')
    .map((ext) => ext.trim().toLowerCase())
    .filter(Boolean);
  return (
    Array.from(files).find((file) =>
      extensions.some((ext) => file.name.toLowerCase().endsWith(ext)),
    ) ?? null
  );
}

/**
 * Excel import is offered only while teams can still be added: draft tournament, outside
 * championships, with room left (same capacity fallback as the creation form).
 */
export function canImportTeams(tournament: Nullable<TournamentDto>): boolean {
  if (!tournament) {
    return false;
  }
  return (
    tournament.status === TournamentStatus.DRAFT &&
    tournament.configuration.competitionMode !== 'championship' &&
    (tournament.teams?.length ?? 0) < registrationCapacity(tournament)
  );
}
