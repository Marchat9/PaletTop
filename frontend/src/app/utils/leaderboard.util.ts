import { DEFAULT_TEAM_DISPLAY, TeamDisplayMode } from 'src/app/models/team-display.model';
import { TeamRosters } from 'src/app/models/team-roster.model';
import { GlobalRankingEntry } from 'src/app/models/global-ranking.model';
import { teamDisplayName, teamLabelParts } from 'src/app/utils/team-label.util';
import {
  LeaderboardCell,
  LeaderboardColumn,
  LeaderboardItem,
  LeaderboardRow,
  TeamIdentityView,
  LeaderboardTable,
  PodiumStep,
} from 'src/app/models/leaderboard.model';
import { Nullable } from 'src/app/models/nullable.model';
import { PodiumStepView } from 'src/app/shared/leaderboard-podium/leaderboard-podium';
import { ScoreCalculation } from 'src/app/models/tournament-configuration-detail.model';
import {
  TrainingClubLeaderboardEntryDto,
  TrainingLeaderboardEntryDto,
} from 'src/app/store/training/training.models';

const PODIUM_PLACES = 3;

/** Visual order of the podium: second on the left, first in the middle, third on the right. */
const PODIUM_ORDER = [2, 1, 3];

/** A row before its rank label is known (it depends on the other rows sharing the rank). */
type UnlabelledRow = Omit<LeaderboardRow, 'rankLabel'>;

/** What a session or club line is ranked on, in this order. */
interface TrainingRankingCriteria {
  wins: number;
  goalAverage: number;
  points: number;
}

interface TournamentLayout {
  columns: LeaderboardColumn[];
  cells: (entry: GlobalRankingEntry) => LeaderboardCell[];
  summary: (entry: GlobalRankingEntry) => string;
  legend: Nullable<string>;
}

function plain(value: number): LeaderboardCell {
  return { value: String(value), tone: 'neutral' };
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

const POINTS_FOR_AGAINST_TITLE =
  'Points pour - points contre (somme des points marqués - somme des points encaissés)';

/**
 * Legend of the victory-based calculations: the abbreviations, then the last resort the server
 * uses when two teams are tied on every criterion (game-by-game gaps from the last one, then the
 * frozen draw), so that no two teams ever share a rank.
 */
export const VICTORY_RANKING_LEGEND =
  'V = victoires · D = défaites · GA = Goal average · PP-PC = points pour - points contre.\n' +
  'Égalité sur tous les critères : départage par l’écart de la dernière partie jouée, puis de la ' +
  'précédente, etc., puis par un tirage au sort figé.';

/** How the session and club leaderboards of a training are ordered (same order as the server). */
export const TRAINING_RANKING_LEGEND =
  'Classement : victoires, puis goal-average, puis points marqués.';

/** Why the order does not follow the stats once the frozen last round of an up-down is played. */
export const FROZEN_LAST_ROUND_NOTICE =
  'Classement figé par la dernière partie : le vainqueur de chaque plateau passe devant son ' +
  'adversaire (plateau 1 → rangs 1 et 2, plateau 2 → rangs 3 et 4…). Les statistiques cumulent ' +
  'toutes les parties.';

/** « 39-20 »: the points scored then conceded. */
function pointsForAgainst(entry: GlobalRankingEntry): string {
  return `${entry.pointsFor}-${entry.pointsAgainst}`;
}

function goalAverage(value: number): LeaderboardCell {
  return {
    value: signed(value),
    tone: value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral',
  };
}

/** « 1= » when several rows share the rank, « 1 » otherwise. */
function withRankLabels(rows: UnlabelledRow[]): LeaderboardRow[] {
  const countByRank = new Map<number, number>();
  for (const entry of rows) {
    countByRank.set(entry.rank, (countByRank.get(entry.rank) ?? 0) + 1);
  }
  return rows.map((entry) => ({
    ...entry,
    rankLabel: (countByRank.get(entry.rank) ?? 0) > 1 ? `${entry.rank}=` : String(entry.rank),
  }));
}

/**
 * Competition ranks of an already sorted list: a row equal to the previous one shares its rank,
 * the next distinct row takes its own position (1, 1, 3).
 */
function competitionRanks<T>(sorted: T[], isTied: (a: T, b: T) => boolean): number[] {
  const ranks: number[] = [];
  sorted.forEach((item, index) => {
    ranks.push(index > 0 && isTied(sorted[index - 1], item) ? ranks[index - 1] : index + 1);
  });
  return ranks;
}

function sameWinsGoalAverageAndPoints(
  a: TrainingRankingCriteria,
  b: TrainingRankingCriteria,
): boolean {
  return a.wins === b.wins && a.goalAverage === b.goalAverage && a.points === b.points;
}

function tournamentLayout(scoreCalculation: ScoreCalculation): TournamentLayout {
  switch (scoreCalculation) {
    case 'tournament_score':
      return {
        columns: [{ label: 'Pts Tournoi', title: 'Points tournoi' }],
        cells: (entry) => [plain(entry.tournamentPoints)],
        summary: (entry) => `${entry.tournamentPoints} pts`,
        legend: null,
      };
    case 'victory_goal_average':
    case 'victory_best_defeats':
    case 'victory_points_scored':
    default:
      return {
        columns: [
          { label: 'V', title: 'Victoires' },
          { label: 'D', title: 'Défaites' },
          { label: 'GA', title: 'Goal average' },
          { label: 'PP-PC', title: POINTS_FOR_AGAINST_TITLE },
        ],
        cells: (entry) => [
          plain(entry.wins),
          plain(entry.losses),
          goalAverage(entry.goalAverage),
          { value: pointsForAgainst(entry), tone: 'neutral' },
        ],
        summary: (entry) =>
          `${entry.wins} V · ${entry.losses} D · ${signed(entry.goalAverage)} · ${pointsForAgainst(entry)}`,
        legend: VICTORY_RANKING_LEGEND,
      };
  }
}

/** Tournament ranking: the server already ranks the teams, ties included. */
export function toTournamentLeaderboard(
  ranking: GlobalRankingEntry[],
  scoreCalculation: ScoreCalculation,
  rosters: TeamRosters = new Map(),
  teamDisplay: TeamDisplayMode = DEFAULT_TEAM_DISPLAY,
): LeaderboardTable {
  const layout = tournamentLayout(scoreCalculation);
  return {
    nameLabel: 'Équipe',
    columns: layout.columns,
    legend: layout.legend,
    notice: ranking.some((entry) => entry.rankedByLastRound) ? FROZEN_LAST_ROUND_NOTICE : null,
    rows: withRankLabels(
      ranking.map((entry) => {
        const parts = teamLabelParts(
          { id: entry.teamId, number: entry.teamNumber },
          teamDisplay,
          rosters,
        );
        return {
          id: entry.teamId,
          rank: entry.rank,
          name: teamDisplayName({ number: entry.teamNumber, name: entry.teamName }),
          players: parts.players,
          number: parts.number,
          hideName: parts.hideName,
          cells: layout.cells(entry),
          summary: layout.summary(entry),
          section: entry.sectionLabel ?? null,
        };
      }),
    ),
  };
}

/**
 * Session leaderboard: sorted by the server (wins, then goal average, then points scored) and kept
 * in that order, ranked here with ties.
 */
export function toSessionLeaderboard(entries: TrainingLeaderboardEntryDto[]): LeaderboardTable {
  const ranks = competitionRanks(entries, sameWinsGoalAverageAndPoints);
  return {
    nameLabel: 'Joueur',
    columns: [
      { label: 'V', title: 'Victoires' },
      { label: 'GA', title: 'Goal average' },
      { label: 'Pts', title: 'Points marqués' },
    ],
    legend: null,
    rows: withRankLabels(
      entries.map((entry, index) => ({
        id: entry.participantId,
        rank: ranks[index],
        name: entry.name,
        cells: [plain(entry.wins), goalAverage(entry.goalAverage), plain(entry.points)],
        summary: `${entry.wins} V · ${signed(entry.goalAverage)} · ${entry.points} pts`,
        section: null,
      })),
    ),
  };
}

/** Club leaderboard: every session of the club added up, sorted by the server like a session. */
export function toClubLeaderboard(entries: TrainingClubLeaderboardEntryDto[]): LeaderboardTable {
  const ranks = competitionRanks(entries, sameWinsGoalAverageAndPoints);
  return {
    nameLabel: 'Membre',
    columns: [
      { label: 'Présences', shortLabel: 'Prés.', title: 'Séances jouées' },
      { label: 'V', title: 'Victoires' },
      { label: 'D', title: 'Défaites' },
      { label: 'GA', title: 'Goal average' },
      { label: 'Pts', title: 'Points marqués' },
    ],
    legend: TRAINING_RANKING_LEGEND,
    rows: withRankLabels(
      entries.map((entry, index) => ({
        id: entry.memberId,
        rank: ranks[index],
        name: entry.name,
        cells: [
          plain(entry.sessionsPlayed),
          plain(entry.wins),
          plain(entry.losses),
          goalAverage(entry.goalAverage),
          plain(entry.points),
        ],
        summary: `${entry.wins} V · ${entry.losses} D · ${signed(entry.goalAverage)} · ${entry.points} pts`,
        section: null,
      })),
    ),
  };
}

/** What a podium shows of a row: how its team is named, none of its statistics. */
function identityOf(row: LeaderboardRow): TeamIdentityView {
  return { name: row.name, players: row.players, number: row.number, hideName: row.hideName };
}

/**
 * Steps of the podium, in visual order (2, 1, 3). Tied rows stand on the same step, and the places
 * they take are skipped: two first ex aequo leave no second step.
 */
export function podiumSteps(rows: LeaderboardRow[]): PodiumStep[] {
  const steps = new Map<number, PodiumStep>();
  for (const entry of rows.filter((candidate) => candidate.rank <= PODIUM_PLACES)) {
    const step = steps.get(entry.rank);
    if (step) {
      step.ids.push(entry.id);
      step.teams.push(identityOf(entry));
    } else {
      steps.set(entry.rank, {
        rank: entry.rank,
        rankLabel: entry.rankLabel,
        place: entry.rank,
        ids: [entry.id],
        teams: [identityOf(entry)],
        summary: entry.summary,
      });
    }
  }
  return PODIUM_ORDER.flatMap((place) => steps.get(place) ?? []);
}

/** Names shown on a podium step before « +N » takes over (many players tied first). */
const PODIUM_MAX_NAMES = 3;

/** The podium as the podium component draws it; `highlightedId` marks the step of that row. */
export function podiumStepViews(
  rows: LeaderboardRow[],
  highlightedId: Nullable<string> = null,
): PodiumStepView[] {
  return podiumSteps(rows).map((step) => ({
    key: step.ids.join('|'),
    place: step.place,
    rankLabel: step.rankLabel,
    teams: step.teams.slice(0, PODIUM_MAX_NAMES),
    hiddenCount: Math.max(0, step.teams.length - PODIUM_MAX_NAMES),
    summary: step.summary,
    isHighlighted: !!highlightedId && step.ids.includes(highlightedId),
  }));
}

/** Rows not standing on the podium. */
export function rowsBelowPodium(rows: LeaderboardRow[]): LeaderboardRow[] {
  return rows.filter((entry) => entry.rank > PODIUM_PLACES);
}

/**
 * What the tables list: the rows (those below the podium when it is shown), with a heading before
 * each new section. The automatic pagination counts these items.
 */
export function leaderboardItems(rows: LeaderboardRow[], showPodium: boolean): LeaderboardItem[] {
  const listed = showPodium ? rowsBelowPodium(rows) : rows;
  const items: LeaderboardItem[] = [];
  let current: Nullable<string> = null;
  listed.forEach((row, index) => {
    if (row.section && row.section !== current) {
      items.push({ kind: 'section', key: `section-${index}`, label: row.section });
    }
    current = row.section;
    items.push({ kind: 'row', key: row.id, row });
  });
  return items;
}

/**
 * A table of the window, `offset` being the index of its first item in `items`. It always opens on
 * the heading of its section: « Suite Principale » when the section began before, « Principale »
 * when it begins here (its heading ended the previous table and was left out there). A heading
 * that would end the table, with no row under it, is left out: the next table opens on it.
 */
function sectionTable(
  items: LeaderboardItem[],
  chunk: LeaderboardItem[],
  offset: number,
): LeaderboardItem[] {
  const last = chunk[chunk.length - 1];
  const kept = chunk.length > 1 && last.kind === 'section' ? chunk.slice(0, -1) : chunk;
  const first = kept[0];
  if (first.kind !== 'row' || !first.row.section) {
    return kept;
  }
  const previous = items[offset - 1];
  const continued = previous?.kind === 'row' && previous.row.section === first.row.section;
  const label = continued ? `Suite ${first.row.section}` : first.row.section;
  return [{ kind: 'section', key: `continued-${first.key}`, label }, ...kept];
}

/**
 * The window of items shown (all of them without a size), cut into one or two tables, each opening
 * on the heading of its section (see `sectionTable`), so every line says where it stands.
 */
export function itemTables(
  items: LeaderboardItem[],
  start: number,
  size: Nullable<number>,
  columns: 1 | 2,
): LeaderboardItem[][] {
  const windowStart = size ? start : 0;
  const window = size ? items.slice(start, start + size) : items;
  if (window.length === 0) {
    return [];
  }
  const half = Math.ceil(window.length / 2);
  const chunks =
    columns === 2 && window.length > 1
      ? [
          { items: window.slice(0, half), offset: windowStart },
          { items: window.slice(half), offset: windowStart + half },
        ]
      : [{ items: window, offset: windowStart }];
  return chunks.map((chunk) => sectionTable(items, chunk.items, chunk.offset));
}

/** « Rangs 4 – 15 »: what a page of a paginated leaderboard shows; null on an empty page. */
export function pageRankLabel(
  items: LeaderboardItem[],
  start: number,
  size: number,
): Nullable<string> {
  const rows = items
    .slice(start, start + size)
    .flatMap((item) => (item.kind === 'row' ? [item.row] : []));
  if (rows.length === 0) {
    return null;
  }
  return `Rangs ${rows[0].rank} – ${rows[rows.length - 1].rank}`;
}
