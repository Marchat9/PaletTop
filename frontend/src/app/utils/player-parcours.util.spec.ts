import { describe, expect, it } from 'vitest';
import {
  MatchesSessionDto,
  SessionMatchDto,
  SessionStatus,
} from 'src/app/models/matches-session.model';
import { computePlayerParcours } from './player-parcours.util';

function match(
  id: string,
  scoreA: number,
  scoreB: number,
  group: string | null,
  extra: Partial<SessionMatchDto> = {},
): SessionMatchDto {
  return {
    id,
    status: 'VALIDATED',
    isBye: false,
    scoreA,
    scoreB,
    plateNumber: 49,
    teamA: { id: 'me', number: 1, name: 'Fer et Fier' },
    teamB: { id: 'other', number: 1, name: 'Les Bigorneaux' },
    poolNumber: null,
    group: group ? { order: 6, name: 'consolante_2', label: group } : null,
    startedAt: null,
    finishedAt: null,
    duration: null,
    ...extra,
  };
}

function session(
  sessionNumber: number,
  status: SessionStatus,
  matches: SessionMatchDto[],
): MatchesSessionDto {
  return { id: `s${sessionNumber}`, sessionNumber, status, isDrawnRound: false, matches };
}

const CLOSED = SessionStatus.CLOSED;
const OPEN = SessionStatus.OPEN;

describe('computePlayerParcours once the current match is validated', () => {
  const texts = (sessions: MatchesSessionDto[], hasQualifiers = true) =>
    computePlayerParcours(sessions, 'me', hasQualifiers).map((step) => [step.state, step.text]);

  it('no longer says the match is in progress', () => {
    expect(texts([session(1, OPEN, [match('m1', 13, 7, null)])], false)).toEqual([
      ['current', 'Match 1 terminé (1 victoire)'],
    ]);
    expect(
      texts([
        session(1, CLOSED, [match('m1', 13, 7, null)]),
        session(2, OPEN, [match('m2', 13, 7, null)]),
      ]),
    ).toEqual([['current', 'Qualifs : partie 2 terminée (2 victoires)']]);
  });

  it('gives the elimination result without waiting for the round to close', () => {
    expect(texts([session(1, OPEN, [match('m1', 13, 7, 'Principale')])])).toEqual([
      ['current', 'Élim. 1 · Principale : gagné 13–7'],
    ]);
  });

  it('keeps the wording of a match that is not validated yet', () => {
    const ongoing = match('m1', 4, 2, null, { status: 'ONGOING' });
    expect(texts([session(1, OPEN, [ongoing])], false)).toEqual([['current', 'Match 1 en cours']]);
  });
});

describe('computePlayerParcours', () => {
  it('sums up the qualifiers, then lists each elimination round with its bracket', () => {
    const steps = computePlayerParcours(
      [
        session(1, CLOSED, [match('m1', 11, 5, null)]),
        session(2, CLOSED, [match('m2', 3, 11, null)]),
        session(3, CLOSED, [match('m3', 11, 9, 'Consolante B')]),
        session(4, OPEN, [match('m4', 0, 0, 'Consolante B', { status: 'ONGOING' })]),
      ],
      'me',
    );

    expect(steps.map((step) => [step.state, step.text])).toEqual([
      ['done', 'Qualifs : 1 victoire, 1 défaite'],
      ['done', 'Élim. 1 · Consolante B : gagné 11–9'],
      ['current', 'Élim. 2 · Consolante B · plaque 49'],
    ]);
  });

  it('reads the score from the side of the team when it is team B', () => {
    const steps = computePlayerParcours(
      [
        session(1, CLOSED, [
          match('m1', 4, 11, null, {
            teamA: { id: 'other', number: 1, name: 'Les Bigorneaux' },
            teamB: { id: 'me', number: 1, name: 'Fer et Fier' },
          }),
        ]),
      ],
      'me',
    );

    expect(steps[0].text).toBe('Qualifs : 1 victoire');
  });

  it('shows a bye of an elimination round as an exemption', () => {
    const steps = computePlayerParcours(
      [
        session(1, CLOSED, [match('m1', 11, 5, null)]),
        session(2, CLOSED, [match('m2', 0, 0, 'Principale', { isBye: true, teamB: null })]),
      ],
      'me',
    );

    expect(steps[1].text).toBe('Élim. 1 · Principale : exempt');
  });

  it('never talks about a repêchage: a loss followed by another round in the same bracket is just a loss', () => {
    const steps = computePlayerParcours(
      [
        session(1, CLOSED, [match('m1', 11, 5, null)]),
        session(2, CLOSED, [match('m2', 10, 11, 'Consolante B')]),
        session(3, OPEN, [match('m3', 0, 0, 'Consolante B', { status: 'ONGOING' })]),
      ],
      'me',
    );

    expect(steps.map((step) => step.text).join(' ')).not.toContain('repêch');
  });

  it('counts plain matches, not qualifiers, in a mode without qualifiers', () => {
    const sessions = [
      session(1, CLOSED, [match('m1', 11, 5, null)]),
      session(2, OPEN, [match('m2', 0, 0, null, { status: 'ONGOING' })]),
    ];

    expect(computePlayerParcours(sessions, 'me', false).map((step) => step.text)).toEqual([
      'Match 2 en cours (1 victoire)',
    ]);
    expect(computePlayerParcours([sessions[0]], 'me', false).map((step) => step.text)).toEqual([
      'Matchs : 1 victoire',
    ]);
  });

  it('is empty when the team plays no round', () => {
    expect(computePlayerParcours([session(1, OPEN, [match('m1', 0, 0, null)])], 'nobody')).toEqual(
      [],
    );
  });
});
