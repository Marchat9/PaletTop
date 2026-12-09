import { SessionMatchDto, SessionStatus } from '../models/matches-session.model';
import { PlayerMatchDto } from '../models/player-match.model';
import { GlobalRankingEntry } from '../models/global-ranking.model';
import { toPlayerMatchView } from '../pages/player-team-match-page/player-team-match-page.utils';
import { toTournamentLeaderboard } from './leaderboard.util';
import { toTournamentAdminMatchGroups } from './match-groups.util';
import { toTournamentRoundHistories } from './rounds-history.util';
import { toTournamentLiveMatches } from './spectator.util';

const rosters = new Map([
  ['a', ['Ana']],
  ['b', ['Bob']],
]);

const match = {
  id: 'm1',
  status: 'VALIDATED',
  isBye: false,
  scoreA: 13,
  scoreB: 7,
  plateNumber: 1,
  teamA: { id: 'a', number: 1, name: 'Les As' },
  teamB: { id: 'b', number: 2, name: 'Les Rois' },
  poolNumber: null,
  group: null,
  startedAt: null,
  finishedAt: null,
  duration: null,
} as SessionMatchDto;

const bye = { ...match, id: 'm2', isBye: true, teamB: null } as unknown as SessionMatchDto;

describe('player names in the tournament views', () => {
  it('are attached to the admin matches by team', () => {
    const [group] = toTournamentAdminMatchGroups([match, bye], rosters);
    expect(group.matches[0]).toMatchObject({ playersA: ['Ana'], playersB: ['Bob'] });
    expect(group.matches[1].playersB).toBeUndefined();
    expect(toTournamentAdminMatchGroups([match])[0].matches[0].playersA).toBeUndefined();
  });

  it('are attached to the closed rounds', () => {
    const session = {
      id: 's1',
      sessionNumber: 1,
      status: SessionStatus.CLOSED,
      isDrawnRound: false,
      matches: [match],
    };
    const [round] = toTournamentRoundHistories([session], 'up_down', false, undefined, rosters);
    expect(round.groups[0].matches[0].playersA).toEqual(['Ana']);
  });

  it('are attached to the ranking rows', () => {
    const entry = { teamId: 'a', teamName: 'Les As', rank: 1 } as GlobalRankingEntry;
    const withNames = toTournamentLeaderboard([entry], 'victory_goal_average', rosters);
    expect(withNames.rows[0].players).toEqual(['Ana']);
    expect(
      toTournamentLeaderboard([entry], 'victory_goal_average').rows[0].players,
    ).toBeUndefined();
  });

  it('follow the side of the player on their match', () => {
    const view = toPlayerMatchView(
      { ...match, session: { sessionNumber: 1 } } as unknown as PlayerMatchDto,
      'b',
      rosters,
    );
    expect(view.myPlayers).toEqual(['Bob']);
    expect(view.opponentPlayers).toEqual(['Ana']);
  });
});

describe('player names on the spectator board', () => {
  it('are attached to the live matches by team', () => {
    const [live, rest] = toTournamentLiveMatches([match, bye], rosters);
    expect(live).toMatchObject({ playersA: ['Ana'], playersB: ['Bob'] });
    expect(rest.playersB).toBeUndefined();
  });
});

describe('team display modes in the tournament views', () => {
  it('give the numbers and hide the names behind the players in the number mode', () => {
    const [group] = toTournamentAdminMatchGroups([match], rosters, 'number_players');
    expect(group.matches[0]).toMatchObject({
      numberA: 1,
      numberB: 2,
      hideNameA: true,
      hideNameB: true,
      playersA: ['Ana'],
    });
    const [live] = toTournamentLiveMatches([match], rosters, 'number_players');
    expect(live).toMatchObject({ numberA: 1, numberB: 2, hideNameA: true, hideNameB: true });
  });

  it('keep the names and give no number in the name and players mode', () => {
    const [group] = toTournamentAdminMatchGroups([match], rosters, 'name_players');
    expect(group.matches[0].numberA).toBeUndefined();
    expect(group.matches[0].hideNameA).toBe(false);
    expect(group.matches[0].playersA).toEqual(['Ana']);
  });

  it('show the team names alone in the name mode', () => {
    const [group] = toTournamentAdminMatchGroups([match], new Map(), 'name');
    expect(group.matches[0]).toMatchObject({ hideNameA: false, hideNameB: false });
    expect(group.matches[0].numberA).toBeUndefined();
    expect(group.matches[0].playersA).toBeUndefined();
  });

  it('apply to the ranking rows and to the sides of the player match', () => {
    const entry = {
      teamId: 'a',
      teamNumber: 1,
      teamName: 'Les As',
      rank: 1,
    } as GlobalRankingEntry;
    expect(
      toTournamentLeaderboard([entry], 'victory_goal_average', rosters, 'number_players').rows[0],
    ).toMatchObject({ number: 1, hideName: true, players: ['Ana'] });

    const view = toPlayerMatchView(
      { ...match, session: { sessionNumber: 1 } } as unknown as PlayerMatchDto,
      'b',
      rosters,
      'number_players',
    );
    expect(view).toMatchObject({ myNumber: 2, opponentNumber: 1, hideMyName: true });
  });
});
