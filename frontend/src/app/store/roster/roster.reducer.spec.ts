import { wsRostersUpdated } from '../realtime/realtime.actions';
import { loadRosters, loadRostersFailure, loadRostersSuccess } from './roster.actions';
import { initialRosterState, rosterReducer } from './roster.reducer';

const rosters = [{ teamId: 'a', players: ['Ana'] }];
const payload = { teamDisplay: 'name_players' as const, rosters };
const loaded = rosterReducer(
  rosterReducer(initialRosterState, loadRosters({ tournamentCode: 'ABCD' })),
  loadRostersSuccess({ tournamentCode: 'ABCD', payload }),
);

describe('rosterReducer', () => {
  it('keeps the display mode and the rosters of the tournament on screen', () => {
    expect(loaded.rosters).toEqual(rosters);
    expect(loaded.teamDisplay).toBe('name_players');
    expect(rosterReducer(loaded, loadRosters({ tournamentCode: 'ABCD' })).rosters).toEqual(rosters);
  });

  it('replaces them on a live update', () => {
    expect(rosterReducer(loaded, wsRostersUpdated({ teamDisplay: 'name', rosters: [] }))).toEqual({
      ...loaded,
      teamDisplay: 'name',
      rosters: [],
    });
  });

  it('drops those of the previous tournament', () => {
    expect(rosterReducer(loaded, loadRosters({ tournamentCode: 'EFGH' })).rosters).toEqual([]);
  });

  it('ignores a late answer for another tournament', () => {
    const other = rosterReducer(loaded, loadRosters({ tournamentCode: 'EFGH' }));
    const late = rosterReducer(other, loadRostersSuccess({ tournamentCode: 'ABCD', payload }));
    expect(late.rosters).toEqual([]);
  });

  it('shows no name when the load fails', () => {
    expect(rosterReducer(loaded, loadRostersFailure()).rosters).toEqual([]);
  });
});
