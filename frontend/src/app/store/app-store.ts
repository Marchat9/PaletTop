import { ActionReducerMap } from '@ngrx/store';
import { AppConfigEffects } from 'src/app/store/app-config/app-config.effects';
import { AppConfigState } from './app-config/app-config.model';
import { appConfigReducer } from './app-config/app-config.reducer';
import { appConfigFeatureKey } from './app-config/app-config.selectors';
import { TournamentEffects } from './tournament/tournament.effects';
import { TournamentState } from './tournament/tournament.models';
import { tournamentReducer } from './tournament/tournament.reducer';
import { tournamentFeatureKey } from './tournament/tournament.selectors';
import { RealtimeEffects } from 'src/app/store/realtime/realtime.effects';
import { TeamEffects } from './team/team.effects';
import { TeamState } from './team/team.reducer';
import { teamReducer } from './team/team.reducer';
import { teamFeatureKey } from './team/team.selectors';
import { SessionEffects } from './session/session.effects';
import { SessionState } from './session/session.reducer';
import { sessionReducer } from './session/session.reducer';
import { sessionFeatureKey } from './session/session.selectors';
import { MatchEffects } from './match/match.effects';
import { MatchState } from './match/match.reducer';
import { matchReducer } from './match/match.reducer';
import { matchFeatureKey } from './match/match.selectors';
import { MatchHistoryEffects } from './match-history/match-history.effects';
import { MatchHistoryState } from './match-history/match-history.reducer';
import { matchHistoryReducer } from './match-history/match-history.reducer';
import { matchHistoryFeatureKey } from './match-history/match-history.selectors';
import { RankingEffects } from './ranking/ranking.effects';
import { RankingState } from './ranking/ranking.reducer';
import { rankingReducer } from './ranking/ranking.reducer';
import { rankingFeatureKey } from './ranking/ranking.selectors';
import { FriendlyMatchEffects } from './friendly-match/friendly-match.effects';
import { FriendlyMatchState } from './friendly-match/friendly-match.reducer';
import { friendlyMatchReducer } from './friendly-match/friendly-match.reducer';
import { friendlyMatchFeatureKey } from './friendly-match/friendly-match.selectors';
import { SuperAdminEffects } from './superadmin/superadmin.effects';
import { SuperAdminState } from './superadmin/superadmin.reducer';
import { superadminReducer } from './superadmin/superadmin.reducer';
import { superadminFeatureKey } from './superadmin/superadmin.selectors';
import { MetricsEffects } from './metrics/metrics.effects';
import { MetricsState } from './metrics/metrics.reducer';
import { metricsReducer } from './metrics/metrics.reducer';
import { metricsFeatureKey } from './metrics/metrics.selectors';
import { SuperAdminTournamentsEffects } from './superadmin-tournaments/superadmin-tournaments.effects';
import { SuperAdminTournamentsState } from './superadmin-tournaments/superadmin-tournaments.reducer';
import { superAdminTournamentsReducer } from './superadmin-tournaments/superadmin-tournaments.reducer';
import { superAdminTournamentsFeatureKey } from './superadmin-tournaments/superadmin-tournaments.selectors';
import { SuperAdminTournamentDetailEffects } from './superadmin-tournament-detail/superadmin-tournament-detail.effects';
import { SuperAdminTournamentDetailState } from './superadmin-tournament-detail/superadmin-tournament-detail.reducer';
import { superAdminTournamentDetailReducer } from './superadmin-tournament-detail/superadmin-tournament-detail.reducer';
import { superAdminTournamentDetailFeatureKey } from './superadmin-tournament-detail/superadmin-tournament-detail.selectors';
import { SuperAdminTrainingDetailEffects } from './superadmin-training-detail/superadmin-training-detail.effects';
import { SuperAdminTrainingDetailState } from './superadmin-training-detail/superadmin-training-detail.reducer';
import { superAdminTrainingDetailReducer } from './superadmin-training-detail/superadmin-training-detail.reducer';
import { superAdminTrainingDetailFeatureKey } from './superadmin-training-detail/superadmin-training-detail.selectors';
import { SuperAdminTrainingsEffects } from './superadmin-trainings/superadmin-trainings.effects';
import { SuperAdminTrainingsState } from './superadmin-trainings/superadmin-trainings.reducer';
import { superAdminTrainingsReducer } from './superadmin-trainings/superadmin-trainings.reducer';
import { superAdminTrainingsFeatureKey } from './superadmin-trainings/superadmin-trainings.selectors';
import { SuperAdminClubsEffects } from './superadmin-clubs/superadmin-clubs.effects';
import { SuperAdminClubsState } from './superadmin-clubs/superadmin-clubs.reducer';
import { superAdminClubsReducer } from './superadmin-clubs/superadmin-clubs.reducer';
import { superAdminClubsFeatureKey } from './superadmin-clubs/superadmin-clubs.selectors';
import { SuperAdminDashboardEffects } from './superadmin-dashboard/superadmin-dashboard.effects';
import {
  SuperAdminDashboardState,
  superAdminDashboardReducer,
} from './superadmin-dashboard/superadmin-dashboard.reducer';
import { superAdminDashboardFeatureKey } from './superadmin-dashboard/superadmin-dashboard.selectors';
import { SpectatorEffects } from './spectator/spectator.effects';
import { SpectatorState } from './spectator/spectator.models';
import { spectatorReducer } from './spectator/spectator.reducer';
import { spectatorFeatureKey } from './spectator/spectator.selectors';
import { TrainingEffects } from './training/training.effects';
import { TrainingState } from './training/training.models';
import { trainingReducer } from './training/training.reducer';
import { trainingFeatureKey } from './training/training.selectors';
import { AppSettingsEffects } from './app-settings/app-settings.effects';
import { AppSettingsState, appSettingsReducer } from './app-settings/app-settings.reducer';
import { appSettingsFeatureKey } from './app-settings/app-settings.selectors';
import { TournamentClubEffects } from './tournament-club/tournament-club.effects';
import { TournamentClubState } from './tournament-club/tournament-club.reducer';
import { tournamentClubReducer } from './tournament-club/tournament-club.reducer';
import { tournamentClubFeatureKey } from './tournament-club/tournament-club.selectors';
import { TournamentPlanEffects } from './tournament-plan/tournament-plan.effects';
import { TournamentPlanState } from './tournament-plan/tournament-plan.reducer';
import { tournamentPlanReducer } from './tournament-plan/tournament-plan.reducer';
import { tournamentPlanFeatureKey } from './tournament-plan/tournament-plan.selectors';

import { RosterEffects } from './roster/roster.effects';
import { RosterState, rosterReducer } from './roster/roster.reducer';
import { rosterFeatureKey } from './roster/roster.selectors';

export interface AppState {
  [appConfigFeatureKey]: AppConfigState;
  [tournamentFeatureKey]: TournamentState;
  [teamFeatureKey]: TeamState;
  [sessionFeatureKey]: SessionState;
  [matchFeatureKey]: MatchState;
  [matchHistoryFeatureKey]: MatchHistoryState;
  [rankingFeatureKey]: RankingState;
  [friendlyMatchFeatureKey]: FriendlyMatchState;
  [superadminFeatureKey]: SuperAdminState;
  [metricsFeatureKey]: MetricsState;
  [superAdminTournamentsFeatureKey]: SuperAdminTournamentsState;
  [superAdminTournamentDetailFeatureKey]: SuperAdminTournamentDetailState;
  [superAdminTrainingsFeatureKey]: SuperAdminTrainingsState;
  [superAdminTrainingDetailFeatureKey]: SuperAdminTrainingDetailState;
  [superAdminClubsFeatureKey]: SuperAdminClubsState;
  [superAdminDashboardFeatureKey]: SuperAdminDashboardState;
  [spectatorFeatureKey]: SpectatorState;
  [trainingFeatureKey]: TrainingState;
  [tournamentClubFeatureKey]: TournamentClubState;
  [appSettingsFeatureKey]: AppSettingsState;
  [tournamentPlanFeatureKey]: TournamentPlanState;
  [rosterFeatureKey]: RosterState;
}

export const reducers: ActionReducerMap<AppState> = {
  [appConfigFeatureKey]: appConfigReducer,
  [tournamentFeatureKey]: tournamentReducer,
  [teamFeatureKey]: teamReducer,
  [sessionFeatureKey]: sessionReducer,
  [matchFeatureKey]: matchReducer,
  [matchHistoryFeatureKey]: matchHistoryReducer,
  [rankingFeatureKey]: rankingReducer,
  [friendlyMatchFeatureKey]: friendlyMatchReducer,
  [superadminFeatureKey]: superadminReducer,
  [metricsFeatureKey]: metricsReducer,
  [superAdminTournamentsFeatureKey]: superAdminTournamentsReducer,
  [superAdminTournamentDetailFeatureKey]: superAdminTournamentDetailReducer,
  [superAdminTrainingsFeatureKey]: superAdminTrainingsReducer,
  [superAdminTrainingDetailFeatureKey]: superAdminTrainingDetailReducer,
  [superAdminClubsFeatureKey]: superAdminClubsReducer,
  [superAdminDashboardFeatureKey]: superAdminDashboardReducer,
  [spectatorFeatureKey]: spectatorReducer,
  [trainingFeatureKey]: trainingReducer,
  [tournamentClubFeatureKey]: tournamentClubReducer,
  [appSettingsFeatureKey]: appSettingsReducer,
  [tournamentPlanFeatureKey]: tournamentPlanReducer,
  [rosterFeatureKey]: rosterReducer,
};

export const effects = [
  AppConfigEffects,
  TournamentEffects,
  RealtimeEffects,
  TeamEffects,
  SessionEffects,
  MatchEffects,
  MatchHistoryEffects,
  RankingEffects,
  FriendlyMatchEffects,
  SuperAdminEffects,
  MetricsEffects,
  SuperAdminTournamentsEffects,
  SuperAdminTournamentDetailEffects,
  SuperAdminTrainingsEffects,
  SuperAdminTrainingDetailEffects,
  SuperAdminClubsEffects,
  SuperAdminDashboardEffects,
  SpectatorEffects,
  TrainingEffects,
  TournamentClubEffects,
  AppSettingsEffects,
  TournamentPlanEffects,
  RosterEffects,
];
