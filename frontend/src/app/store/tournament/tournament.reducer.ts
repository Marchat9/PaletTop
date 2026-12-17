import { TeamDisplayMode } from 'src/app/models/team-display.model';
import { createReducer, on } from '@ngrx/store';
import {
  createTournament,
  createTournamentFailure,
  createTournamentSuccess,
  disconnectTournamentAdministrator,
  forgetTournamentPlayerCodes,
  loadTournamentInformation,
  loadTournamentInformationFailure,
  loadTournamentInformationSuccess,
  resetTournament,
} from './tournament.actions';
import {
  connectTournamentAdministrator,
  connectTournamentAdministratorFailure,
  connectTournamentAdministratorSuccess,
  updateTournamentAdministratorConfiguration,
  updateTournamentAdministratorConfigurationFailure,
  updateTournamentAdministratorConfigurationSuccess,
  updateTournamentDisplay,
  updateTournamentDisplayFailure,
  updateTournamentDisplaySuccess,
  removeTournamentAdministratorTeam,
  removeTournamentAdministratorTeamFailure,
  removeTournamentAdministratorTeamSuccess,
  updateTournamentAdministratorSingleTeam,
  updateTournamentAdministratorSingleTeamFailure,
  updateTournamentAdministratorSingleTeamSuccess,
  updateTournamentAdministratorTeam,
  updateTournamentAdministratorTeamFailure,
  updateTournamentAdministratorTeamSuccess,
} from './tournament.admin.actions';
import {
  completeTournament,
  completeTournamentFailure,
  completeTournamentSuccess,
  cancelSession,
  cancelSessionFailure,
  cancelSessionSuccess,
  nextSession,
  nextSessionFailure,
  nextSessionSuccess,
  startTournament,
  startTournamentFailure,
  startTournamentSuccess,
} from './tournament.match.actions';
import { TournamentState } from './tournament.models';
import { wsTournamentUpdated } from 'src/app/store/realtime/realtime.actions';
import { updateLocalStorageData } from '../app-config/app-config.actions';
import {
  STORAGE_TOURNAMENT_CODE_KEY,
  STORAGE_TOURNAMENT_PASSWORD_KEY,
  STORAGE_TOURNAMENT_PLAYER_CODE_KEY,
  STORAGE_TOURNAMENT_TEAM_CODE_KEY,
} from '../app-config/app-config.effects';

export const initialTournamentState: TournamentState = {
  tournament: { data: null, isLoading: false, error: null },
  isAdminView: false,
  adminInformations: null,
  playerInformations: null,
  adminRequest: {
    tournamentCreation: { isLoading: false, error: null },
    updateConfiguration: { isLoading: false, error: null },
    updateTeams: { isLoading: false, error: null },
    updateTeam: { isLoading: false, error: null },
    deleteTeam: { isLoading: false, error: null },
    startTournament: { isLoading: false, error: null, teamCountChanged: false },
    nextSession: { isLoading: false, error: null },
    cancelSession: { isLoading: false, error: null },
    completeTournament: { isLoading: false, error: null },
  },
  lastRequestedCode: null,
};

function withTeamDisplay(state: TournamentState, teamDisplay: TeamDisplayMode): TournamentState {
  const data = state.tournament.data;
  if (!data) {
    return state;
  }
  const configuration = { ...data.configuration, teamDisplay };
  return { ...state, tournament: { ...state.tournament, data: { ...data, configuration } } };
}

export const tournamentReducer = createReducer(
  initialTournamentState,

  // `tournament:updated` carries the meta view (status, configuration, tournamentStatus), NOT the
  // registered teams: merging keeps the team list the admin already has instead of blanking it. If
  // the server ever includes teams, they take precedence.
  on(wsTournamentUpdated, (state, { tournament }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      data: state.tournament.data
        ? {
            ...state.tournament.data,
            ...tournament,
            teams: tournament.teams ?? state.tournament.data.teams,
          }
        : tournament,
    },
  })),

  // Tournament creation
  on(createTournament, (state) => ({
    ...state,
    adminInformations: initialTournamentState.adminInformations,
    adminRequest: {
      ...state.adminRequest,
      tournamentCreation: {
        ...state.adminRequest.tournamentCreation,
        error: null,
        isLoading: true,
      },
    },
  })),
  on(createTournamentSuccess, (state, { tournament, password }) => ({
    ...state,
    tournament: {
      data: tournament,
      isLoading: false,
      error: null,
    },
    isAdminView: true,
    adminInformations: {
      code: tournament.code,
      password,
    },
    adminRequest: {
      ...state.adminRequest,
      tournamentCreation: {
        ...state.adminRequest.tournamentCreation,
        isLoading: false,
      },
    },
  })),
  on(createTournamentFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      tournamentCreation: {
        ...state.adminRequest.tournamentCreation,
        isLoading: false,
        error,
      },
    },
  })),

  // Admin connection
  on(updateLocalStorageData, (state, { data }) => ({
    ...state,
    adminInformations:
      typeof data[STORAGE_TOURNAMENT_CODE_KEY] === 'string' ||
      typeof data[STORAGE_TOURNAMENT_PASSWORD_KEY] === 'string'
        ? {
            ...(state.adminInformations || {}),
            code: data[STORAGE_TOURNAMENT_CODE_KEY] as string,
            password: data[STORAGE_TOURNAMENT_PASSWORD_KEY] as string,
          }
        : state.adminInformations,
    playerInformations:
      typeof data[STORAGE_TOURNAMENT_PLAYER_CODE_KEY] === 'string' &&
      typeof data[STORAGE_TOURNAMENT_TEAM_CODE_KEY] === 'string'
        ? {
            tournamentCode: data[STORAGE_TOURNAMENT_PLAYER_CODE_KEY] as string,
            teamCode: data[STORAGE_TOURNAMENT_TEAM_CODE_KEY] as string,
          }
        : state.playerInformations,
  })),
  on(connectTournamentAdministrator, (state, { code, password }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      isLoading: true,
    },
    adminInformations: {
      code,
      password,
    },
  })),
  on(connectTournamentAdministratorSuccess, (state, { tournament }) => ({
    ...state,
    tournament: {
      data: tournament,
      isLoading: false,
      error: null,
    },
    isAdminView: true,
  })),
  on(connectTournamentAdministratorFailure, (state, { error }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      isLoading: false,
      error,
    },
    adminInformations: null,
  })),

  // Load tournament information as player
  on(loadTournamentInformation, (state) => ({
    ...state,
    tournament: {
      ...state.tournament,
      isLoading: true,
    },
  })),
  on(loadTournamentInformationSuccess, (state, { tournament, teamCode }) => ({
    ...state,
    tournament: {
      data: tournament,
      isLoading: false,
      error: null,
    },
    isAdminView: false,
    playerInformations: { tournamentCode: tournament.code, teamCode },
  })),
  on(loadTournamentInformationFailure, (state, { error }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      isLoading: false,
      error,
    },
  })),
  on(forgetTournamentPlayerCodes, (state) => ({
    ...state,
    playerInformations: null,
  })),

  // Update tournament configuration as admin
  // Applied at once so the choice follows the finger, and put back if the server refuses.
  on(updateTournamentDisplay, (state, { teamDisplay }) => withTeamDisplay(state, teamDisplay)),
  on(updateTournamentDisplayFailure, (state, { previous }) => withTeamDisplay(state, previous)),
  on(updateTournamentDisplaySuccess, (state, { tournament }) => ({
    ...state,
    tournament: { ...state.tournament, data: tournament },
  })),
  on(updateTournamentAdministratorConfiguration, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      updateConfiguration: {
        ...initialTournamentState.adminRequest.updateConfiguration,
        isLoading: true,
      },
    },
  })),
  on(updateTournamentAdministratorConfigurationSuccess, (state, { tournament }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      data: tournament,
    },
    adminRequest: {
      ...state.adminRequest,
      updateConfiguration: {
        ...state.adminRequest.updateConfiguration,
        isLoading: false,
      },
    },
  })),
  on(updateTournamentAdministratorConfigurationFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      updateConfiguration: {
        ...state.adminRequest.updateConfiguration,
        isLoading: false,
        error,
      },
    },
  })),

  // Update tournament teams as admin
  on(updateTournamentAdministratorTeam, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      updateTeams: {
        ...initialTournamentState.adminRequest.updateTeams,
        isLoading: true,
      },
    },
  })),
  on(updateTournamentAdministratorTeamSuccess, (state, { tournament }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      data: tournament,
    },
    adminRequest: {
      ...state.adminRequest,
      updateTeams: {
        ...state.adminRequest.updateTeams,
        isLoading: false,
      },
    },
  })),
  on(updateTournamentAdministratorTeamFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      updateTeams: {
        ...state.adminRequest.updateTeams,
        isLoading: false,
        error,
      },
    },
  })),

  // Update a single team as admin
  on(updateTournamentAdministratorSingleTeam, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      updateTeam: {
        ...initialTournamentState.adminRequest.updateTeam,
        isLoading: true,
      },
    },
  })),
  on(updateTournamentAdministratorSingleTeamSuccess, (state, { team }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      data: state.tournament.data
        ? {
            ...state.tournament.data,
            teams: state.tournament.data.teams.map((t) =>
              t.id === team.id
                ? { ...t, name: team.name, code: team.code, players: team.players }
                : t,
            ),
          }
        : state.tournament.data,
    },
    adminRequest: {
      ...state.adminRequest,
      updateTeam: {
        ...state.adminRequest.updateTeam,
        isLoading: false,
      },
    },
  })),
  on(updateTournamentAdministratorSingleTeamFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      updateTeam: {
        ...state.adminRequest.updateTeam,
        isLoading: false,
        error,
      },
    },
  })),

  // Remove a team as admin
  on(removeTournamentAdministratorTeam, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      deleteTeam: {
        ...initialTournamentState.adminRequest.deleteTeam,
        isLoading: true,
      },
    },
  })),
  on(removeTournamentAdministratorTeamSuccess, (state, { teamId }) => ({
    ...state,
    tournament: {
      ...state.tournament,
      data: state.tournament.data
        ? {
            ...state.tournament.data,
            teams: state.tournament.data.teams.filter((t) => t.id !== teamId),
          }
        : state.tournament.data,
    },
    adminRequest: {
      ...state.adminRequest,
      deleteTeam: {
        ...state.adminRequest.deleteTeam,
        isLoading: false,
      },
    },
  })),
  on(removeTournamentAdministratorTeamFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      deleteTeam: {
        ...state.adminRequest.deleteTeam,
        isLoading: false,
        error,
      },
    },
  })),

  // Start tournament
  on(startTournament, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      startTournament: { isLoading: true, error: null, teamCountChanged: false },
    },
  })),
  on(startTournamentSuccess, (state, { tournament }) => ({
    ...state,
    tournament: { ...state.tournament, data: tournament },
    adminRequest: {
      ...state.adminRequest,
      startTournament: { isLoading: false, error: null, teamCountChanged: false },
    },
  })),
  on(startTournamentFailure, (state, { error, teamCountChanged }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      startTournament: { isLoading: false, error, teamCountChanged },
    },
  })),

  // Next session
  on(nextSession, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      nextSession: { isLoading: true, error: null },
    },
  })),
  on(nextSessionSuccess, (state, { tournament }) => ({
    ...state,
    tournament: { ...state.tournament, data: tournament },
    adminRequest: {
      ...state.adminRequest,
      nextSession: { isLoading: false, error: null },
    },
  })),
  on(nextSessionFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      nextSession: { isLoading: false, error },
    },
  })),

  // Cancel the latest session
  on(cancelSession, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      cancelSession: { isLoading: true, error: null },
    },
  })),
  on(cancelSessionSuccess, (state, { tournament }) => ({
    ...state,
    tournament: { ...state.tournament, data: tournament },
    adminRequest: {
      ...state.adminRequest,
      cancelSession: { isLoading: false, error: null },
    },
  })),
  on(cancelSessionFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      cancelSession: { isLoading: false, error },
    },
  })),

  // Complete tournament
  on(completeTournament, (state) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      completeTournament: { isLoading: true, error: null },
    },
  })),
  on(completeTournamentSuccess, (state, { tournament }) => ({
    ...state,
    tournament: { ...state.tournament, data: tournament },
    adminRequest: {
      ...state.adminRequest,
      completeTournament: { isLoading: false, error: null },
    },
  })),
  on(completeTournamentFailure, (state, { error }) => ({
    ...state,
    adminRequest: {
      ...state.adminRequest,
      completeTournament: { isLoading: false, error },
    },
  })),

  on(resetTournament, (state) => ({
    ...state,
    tournament: initialTournamentState.tournament,
    isAdminView: false,
  })),
  on(disconnectTournamentAdministrator, (state) => ({
    ...state,
    adminInformations: null,
  })),
);
