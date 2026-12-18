import { ApiCall, ApiCallStatus } from 'src/app/models/api-call.model';
import { Nullable } from '../../models/nullable.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentPlan } from 'src/app/models/tournament-plan.model';
import { TournamentConfigurationDetailsDto } from 'src/app/models/tournament-configuration-detail.model';

export interface TournamentStatusInfo {
  currentSession: number;
  phaseName: string;
  canFinishTournament: boolean;
  canGenerateNewSession: boolean;
}

export interface TournamentDto {
  id: string;
  code: string;
  name: string;
  date: Date;
  description?: string;
  configuration: TournamentConfigurationDetailsDto;
  status: TournamentStatus;
  teams: TounamentTeamDto[];
  createdAt: string;
  tournamentStatus: Nullable<TournamentStatusInfo>;
  /** Admin view of a structured tournament: frozen at launch, computed from the registered teams in draft. */
  plan?: Nullable<TournamentPlan>;
}

export interface TounamentTeamDto {
  id: string;
  code?: string;
  club?: string;
  /** Position of the team in its tournament. */
  number: number;
  /** Absent when the admin gave none. */
  name: string | null;
  players: TounamentTeamPlayerDto[];
  matches?: TounamentTeamMatchDto[];
}

export interface TounamentTeamPlayerDto {
  id: string;
  name: string;
  club?: string;
}

export interface TounamentTeamPlayerClubDto {
  id: Nullable<string>;
  name: string;
}

export interface TounamentTeamMatchDto {
  id: string;
  scoreA: number;
  scoreB: number;
  status: string;
  sessionNumber: Nullable<number>;
  teamA: TounamentTeamMatchTeamResumeDto;
  teamB: TounamentTeamMatchTeamResumeDto;
  isBye: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TounamentTeamMatchTeamResumeDto {
  id: string;
  name: string;
}

export interface StartTournamentStatus extends ApiCallStatus {
  /** The last start was refused because the team count changed since the launch check. */
  teamCountChanged: boolean;
}

export interface TournamentAdminRequest {
  tournamentCreation: ApiCallStatus;
  updateConfiguration: ApiCallStatus;
  updateTeams: ApiCallStatus;
  updateTeam: ApiCallStatus;
  deleteTeam: ApiCallStatus;
  startTournament: StartTournamentStatus;
  nextSession: ApiCallStatus;
  cancelSession: ApiCallStatus;
  completeTournament: ApiCallStatus;
}

export interface TournamentAdminSession {
  code: string;
  password: string;
}

export interface TournamentPlayerSession {
  tournamentCode: string;
  teamCode: string;
}

export interface TournamentState {
  tournament: ApiCall<Nullable<TournamentDto>>;
  // Whether `tournament.data` is the admin view (every team code) rather than the player view,
  // which only carries the player's own team code: both views share the same slot.
  isAdminView: boolean;
  adminInformations: Nullable<TournamentAdminSession>;
  // Codes of the last tournament joined as a player, kept to prefill the join popup.
  playerInformations: Nullable<TournamentPlayerSession>;
  adminRequest: TournamentAdminRequest;
  lastRequestedCode: Nullable<string>;
}
