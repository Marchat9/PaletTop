import { MatchesSessionDto, SessionStatus } from 'src/app/models/matches-session.model';
import { wsSessionCancelled } from 'src/app/store/realtime/realtime.actions';
import { initialSessionState, sessionReducer } from './session.reducer';

const session = (sessionNumber: number, status: SessionStatus): MatchesSessionDto => ({
  id: `s${sessionNumber}`,
  sessionNumber,
  status,
  isDrawnRound: true,
  matches: [],
});

describe('sessionReducer', () => {
  describe('a cancelled round', () => {
    it('drops the deleted round and reopens the one before it', () => {
      const state = {
        data: {
          data: [session(1, SessionStatus.CLOSED), session(2, SessionStatus.OPEN)],
          isLoading: false,
          error: null,
        },
      };

      const next = sessionReducer(
        state,
        wsSessionCancelled({
          cancelled: { sessionNumber: 2, previousSession: session(1, SessionStatus.OPEN) },
        }),
      );

      expect(next.data.data).toEqual([session(1, SessionStatus.OPEN)]);
    });

    it('leaves the state alone when the rounds are not loaded yet', () => {
      const next = sessionReducer(
        initialSessionState,
        wsSessionCancelled({
          cancelled: { sessionNumber: 2, previousSession: session(1, SessionStatus.OPEN) },
        }),
      );

      expect(next).toBe(initialSessionState);
    });
  });
});
