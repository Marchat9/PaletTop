import { byeLabelOf } from '../bye-label.util';
import { TeamRosters } from 'src/app/models/team-roster.model';
import { rostersOfTournament, teamDisplayOfTournament } from 'src/app/utils/team-roster.util';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { teamDisplayName, teamLabelParts } from 'src/app/utils/team-label.util';
import { TeamDisplayMode } from 'src/app/models/team-display.model';
import { Nullable } from 'src/app/models/nullable.model';
import { SessionMatchDto } from 'src/app/models/matches-session.model';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import {
  buildPdfFooter,
  buildTournamentPdfHeader,
  PDF_PAGE_MARGINS,
  PDF_STYLES,
  PDF_TABLE_LAYOUT,
  pdfFileSlug,
  pdfTeamCell,
} from './tournament-pdf.util';

export interface PdfMatchGroup {
  /** Pool or bracket name; null when the round has a single unnamed group. */
  label: Nullable<string>;
  matches: SessionMatchDto[];
}

export interface PdfMatchRound {
  sessionNumber: number;
  /** Phase of the round: « Phase qualificative 1/4 », « Quarts de finale »… */
  label: string;
  groups: PdfMatchGroup[];
}

function matchRow(
  match: SessionMatchDto,
  rosters: TeamRosters,
  teamDisplay: TeamDisplayMode,
): TableCell[] {
  const a = teamLabelParts(match.teamA, teamDisplay, rosters);
  const b = match.teamB ? teamLabelParts(match.teamB, teamDisplay, rosters) : undefined;
  if (match.isBye) {
    return [
      { text: '—', alignment: 'center' },
      pdfTeamCell(teamDisplayName(match.teamA), a.players, {
        number: a.number,
        hideName: a.hideName,
      }),
      { text: byeLabelOf(match), italics: true, alignment: 'center', color: '#666666' },
      '',
    ];
  }
  const winnerA = match.scoreA > match.scoreB;
  const winnerB = match.scoreB > match.scoreA;
  return [
    { text: `${match.plateNumber ?? ''}`, alignment: 'center' },
    pdfTeamCell(teamDisplayName(match.teamA), a.players, {
      bold: winnerA,
      number: a.number,
      hideName: a.hideName,
    }),
    { text: `${match.scoreA} – ${match.scoreB}`, bold: true, alignment: 'center' },
    pdfTeamCell(match.teamB ? teamDisplayName(match.teamB) : '', b?.players, {
      bold: winnerB,
      alignment: 'right',
      number: b?.number,
      hideName: b?.hideName,
    }),
  ];
}

function groupTable(
  group: PdfMatchGroup,
  rosters: TeamRosters,
  teamDisplay: TeamDisplayMode,
): Content[] {
  const header: TableCell[] = [
    { text: 'Plaque', style: 'tableHeader', alignment: 'center' },
    { text: 'Équipe', style: 'tableHeader' },
    { text: 'Score', style: 'tableHeader', alignment: 'center' },
    { text: 'Équipe', style: 'tableHeader', alignment: 'right' },
  ];
  return [
    ...(group.label ? [{ text: group.label, style: 'groupTitle' }] : []),
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [44, '*', 64, '*'],
        body: [header, ...group.matches.map((match) => matchRow(match, rosters, teamDisplay))],
      },
      layout: PDF_TABLE_LAYOUT,
      margin: [0, 0, 0, 10],
    },
  ];
}

export function matchesPdfFileName(tournament: TournamentDto): string {
  return `matchs-${pdfFileSlug(tournament.name)}.pdf`;
}

/** A4 list of every match, round after round, each round grouped by pool or bracket. */
export function buildMatchesPdf(
  tournament: TournamentDto,
  rounds: PdfMatchRound[],
  appUrl: string,
): TDocumentDefinitions {
  const ordered = [...rounds].sort((a, b) => a.sessionNumber - b.sessionNumber);
  const rosters = rostersOfTournament(tournament);
  const teamDisplay = teamDisplayOfTournament(tournament);
  return {
    info: { title: `Matchs · ${tournament.name}` },
    pageSize: 'A4',
    pageMargins: PDF_PAGE_MARGINS,
    defaultStyle: { fontSize: 10 },
    styles: {
      ...PDF_STYLES,
      roundTitle: { fontSize: 14, bold: true, margin: [0, 8, 0, 6] },
      groupTitle: { fontSize: 10, bold: true, color: '#7a5400', margin: [0, 2, 0, 4] },
    },
    footer: buildPdfFooter(tournament.name),
    content: [
      ...buildTournamentPdfHeader({
        tournamentName: tournament.name,
        tournamentCode: tournament.code,
        appUrl,
        spectatorUrl: `${appUrl}/spectateur/${tournament.code}`,
        subtitle: 'Tous les matchs',
      }),
      ...ordered.flatMap((round) => [
        {
          text: `Round ${round.sessionNumber} · ${round.label}`,
          style: 'roundTitle',
          // Never leave a round title alone at the bottom of a page.
          headlineLevel: 1,
        } as Content,
        ...round.groups.flatMap((group) => groupTable(group, rosters, teamDisplay)),
      ]),
    ],
    pageBreakBefore: (current, nodes) =>
      current.headlineLevel === 1 && nodes.getFollowingNodesOnPage().length === 0,
  };
}
