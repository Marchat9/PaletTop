import { TeamDisplayMode } from 'src/app/models/team-display.model';
import type { ContentTable, ContentText } from 'pdfmake/interfaces';
import { SessionMatchDto } from 'src/app/models/matches-session.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { buildMatchesPdf, matchesPdfFileName, PdfMatchRound } from './matches-pdf.util';

const TOURNAMENT = {
  id: 't1',
  code: 'OPEN',
  name: 'Open de Vannes',
  status: TournamentStatus.FINISHED,
  configuration: { competitionMode: 'standard' },
} as TournamentDto;

function match(id: string, scoreA: number, scoreB: number, extra: Partial<SessionMatchDto> = {}) {
  return {
    id,
    status: 'VALIDATED',
    isBye: false,
    scoreA,
    scoreB,
    plateNumber: 1,
    teamA: { id: `${id}-a`, name: `${id} A` },
    teamB: { id: `${id}-b`, name: `${id} B` },
    ...extra,
  } as SessionMatchDto;
}

const ROUNDS: PdfMatchRound[] = [
  {
    sessionNumber: 2,
    label: 'Tableau principal',
    groups: [{ label: 'Tableau principal', matches: [match('final', 9, 13)] }],
  },
  {
    sessionNumber: 1,
    label: 'Qualifications',
    groups: [
      {
        label: 'Poule 1',
        matches: [
          match('m1', 13, 7),
          match('bye', 13, 0, { isBye: true, teamB: null, plateNumber: null }),
        ],
      },
    ],
  },
];

function content() {
  return buildMatchesPdf(TOURNAMENT, ROUNDS, 'https://palettop.fr').content as unknown[];
}

function tables(): ContentTable[] {
  return content().filter((block) => (block as ContentTable).table) as ContentTable[];
}

describe('buildMatchesPdf', () => {
  it('lists the rounds in playing order with their phase', () => {
    const titles = content()
      .filter((block) => (block as ContentText).style === 'roundTitle')
      .map((block) => (block as ContentText).text);

    expect(titles).toEqual(['Round 1 · Qualifications', 'Round 2 · Tableau principal']);
  });

  it('shows each match score in the middle and the winner in bold', () => {
    const all = tables();
    const qualifying = all[all.length - 2].table;
    const [plate, teamA, score, teamB] = qualifying.body[1] as { text: string; bold?: boolean }[];

    expect(qualifying.headerRows).toBe(1);
    expect(plate.text).toBe('1');
    expect(score.text).toBe('13 – 7');
    expect(teamA.bold).toBe(true);
    expect(teamB.bold).toBe(false);
  });

  it('marks a bye instead of a score', () => {
    const all = tables();
    const byeRow = all[all.length - 2].table.body[2] as { text: string }[];

    expect(byeRow[2].text).toBe('Exempté');
  });

  it('titles each pool or bracket', () => {
    const groups = content()
      .filter((block) => (block as ContentText).style === 'groupTitle')
      .map((block) => (block as ContentText).text);

    expect(groups).toEqual(['Poule 1', 'Tableau principal']);
  });

  it('names the file after the tournament', () => {
    expect(matchesPdfFileName(TOURNAMENT)).toBe('matchs-open-de-vannes.pdf');
  });
});

describe('matches PDF player names', () => {
  const document = (teamDisplay: TeamDisplayMode) => {
    const tournament = {
      name: 'Open',
      code: 'OPEN',
      configuration: { teamDisplay },
      teams: [
        { id: 'a', number: 1, name: 'Les As', players: [{ name: 'Ana' }, { name: 'Abel' }] },
        { id: 'b', number: 2, name: 'Les Rois', players: [{ name: 'Bob' }] },
      ],
    } as never;
    const match = {
      isBye: false,
      scoreA: 13,
      scoreB: 7,
      plateNumber: 1,
      teamA: { id: 'a', number: 1, name: 'Les As' },
      teamB: { id: 'b', number: 2, name: 'Les Rois' },
    } as never;
    const bye = { isBye: true, teamA: { id: 'b', number: 2, name: 'Les Rois' } } as never;
    const rounds = [
      { sessionNumber: 1, label: 'Partie 1', groups: [{ label: null, matches: [match, bye] }] },
    ];
    return JSON.stringify(buildMatchesPdf(tournament, rounds, 'https://palettop.fr').content);
  };

  it('prints them under each team, byes included', () => {
    expect(document('name_players')).toContain('Ana · Abel');
    expect(document('name_players').match(/\\nBob/g)).toHaveLength(2);
  });

  it('prints none when the mode shows the team names alone', () => {
    expect(document('name')).not.toContain('Ana');
    expect(document('name')).not.toContain('Bob');
  });

  it('prints the number and the players instead of the name', () => {
    const text = document('number_players');
    expect(text).toContain('N°1');
    expect(text).toContain('Ana · Abel');
    expect(text).not.toContain('Les As');
  });

  it('prints the players alone, without number nor name', () => {
    const text = document('players');
    expect(text).toContain('Ana · Abel');
    expect(text).not.toContain('N°');
    expect(text).not.toContain('Les As');
  });
});
