import { TeamDisplayMode } from '../models/team-display.model';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { TournamentConfigurationDto } from 'src/app/models/tournament-configuration.model';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { environment } from 'src/environments/environment';
import { TeamConfigCreateTeamPayload } from '../models/team-config.model';
import { StartTournamentBody } from '../models/tournament-plan.model';

@Injectable({
  providedIn: 'root',
})
export class TournamentService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.backBaseApiUrl;

  public createTournament(config: TournamentConfigurationDto): Observable<TournamentDto> {
    return this.http.post<TournamentDto>(`${this.apiBaseUrl}/tournaments`, config);
  }

  public getAdminTournament(code: string, password: string): Observable<TournamentDto> {
    return this.http.post<TournamentDto>(`${this.apiBaseUrl}/tournaments/admin-access`, {
      code,
      password,
    });
  }

  public joinTournamentAsPlayer(
    tournamentCode: string,
    teamCode: string,
  ): Observable<TournamentDto> {
    return this.http.post<TournamentDto>(`${this.apiBaseUrl}/tournaments/join`, {
      tournamentCode,
      teamCode,
    });
  }

  public updateTournamentConfiguration(
    idTournament: string,
    tournament: TournamentConfigurationDto,
    password: string,
  ): Observable<TournamentDto> {
    const { adminPassword, ...rest } = tournament;

    return this.http.patch<TournamentDto>(
      `${this.apiBaseUrl}/tournaments/${idTournament}/configuration`,
      { password, ...rest },
    );
  }

  /** The display settings stay editable once the tournament has started. */
  public updateDisplay(
    code: string,
    password: string,
    teamDisplay: TeamDisplayMode,
  ): Observable<TournamentDto> {
    return this.http.patch<TournamentDto>(
      `${this.apiBaseUrl}/tournaments/${encodeURIComponent(code)}/display`,
      { password, teamDisplay },
    );
  }

  public addTeamsToTournament(
    tournamentCode: string,
    teams: TeamConfigCreateTeamPayload[],
    password: string,
  ): Observable<TournamentDto> {
    return this.http.post<TournamentDto>(
      `${this.apiBaseUrl}/tournaments/${encodeURIComponent(tournamentCode)}/teams`,
      {
        password,
        teams: teams,
      },
    );
  }

  public start(code: string, body: StartTournamentBody): Observable<TournamentDto> {
    return this.http.post<TournamentDto>(
      `${this.apiBaseUrl}/tournaments/${encodeURIComponent(code)}/start`,
      body,
    );
  }

  public nextSession(code: string, password: string): Observable<TournamentDto> {
    return this.http.post<TournamentDto>(
      `${this.apiBaseUrl}/tournaments/${encodeURIComponent(code)}/matches/next-session`,
      { password },
    );
  }

  /** Deletes the latest round and reopens the one before it. */
  public cancelLastSession(
    code: string,
    password: string,
    confirmLoseScores: boolean,
  ): Observable<TournamentDto> {
    return this.http.delete<TournamentDto>(
      `${this.apiBaseUrl}/tournaments/${encodeURIComponent(code)}/sessions/last`,
      { body: { password, confirmLoseScores } },
    );
  }

  public completeTournament(code: string, password: string): Observable<TournamentDto> {
    return this.http.post<TournamentDto>(
      `${this.apiBaseUrl}/tournaments/${encodeURIComponent(code)}/complete`,
      {
        password,
      },
    );
  }
}
