import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ExpectedScore, previousScoreBody } from 'src/app/utils/stale-score.util';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Nullable } from 'src/app/models/nullable.model';
import {
  AdminTrainingDto,
  TrainingClubViewDto,
  TrainingClubViewRequest,
  TrainingCurrentMatchDto,
  TrainingClubLeaderboardEntryDto,
  TrainingLeaderboardEntryDto,
  TrainingMatchDto,
  TrainingMemberDto,
  TrainingRoundCancelledDto,
  TrainingRoundDto,
  TrainingSessionAdminDto,
  TrainingSessionConfigurationDto,
  TrainingSessionPublicDto,
  TrainingSessionSummaryDto,
} from 'src/app/store/training/training.models';

@Injectable({
  providedIn: 'root',
})
export class TrainingService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.backBaseApiUrl;

  // ---------------- Training (roster) ----------------
  public createTraining(
    code: string,
    name: string,
    description: string | undefined,
    adminPassword: string,
  ): Observable<AdminTrainingDto> {
    return this.http.post<AdminTrainingDto>(`${this.apiBaseUrl}/trainings`, {
      code,
      name,
      description,
      adminPassword,
    });
  }

  public getAdminTraining(code: string, password: string): Observable<AdminTrainingDto> {
    return this.http.post<AdminTrainingDto>(`${this.apiBaseUrl}/trainings/admin-access`, {
      code,
      password,
    });
  }

  public updateTraining(
    code: string,
    password: string,
    name?: string,
    description?: string,
  ): Observable<AdminTrainingDto> {
    return this.http.patch<AdminTrainingDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}`,
      {
        password,
        name,
        description,
      },
    );
  }

  public addMember(code: string, password: string, name: string): Observable<AdminTrainingDto> {
    return this.http.post<AdminTrainingDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/members`,
      {
        password,
        name,
      },
    );
  }

  public renameMember(
    code: string,
    memberId: string,
    password: string,
    name: string,
  ): Observable<AdminTrainingDto> {
    return this.http.patch<AdminTrainingDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/members/${memberId}`,
      { password, name },
    );
  }

  public regenerateMemberCode(
    code: string,
    memberId: string,
    password: string,
  ): Observable<TrainingMemberDto> {
    return this.http.post<TrainingMemberDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/members/${memberId}/regenerate-code`,
      { password },
    );
  }

  /** `memberId` null: the group no longer has a member who is also its admin. */
  public setAdminMember(
    code: string,
    password: string,
    memberId: Nullable<string>,
  ): Observable<AdminTrainingDto> {
    return this.http.put<AdminTrainingDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/admin-member`,
      { password, memberId: memberId ?? null },
    );
  }

  public removeMember(
    code: string,
    memberId: string,
    password: string,
  ): Observable<AdminTrainingDto> {
    return this.http.delete<AdminTrainingDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/members/${memberId}`,
      { body: { password } },
    );
  }

  // ---------------- Sessions ----------------
  public createSession(
    trainingCode: string,
    password: string,
    configuration: TrainingSessionConfigurationDto,
  ): Observable<TrainingSessionAdminDto> {
    const { name, ...settings } = configuration;
    return this.http.post<TrainingSessionAdminDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(trainingCode)}/sessions`,
      { password, ...settings, ...(name ? { name } : {}) },
    );
  }

  public listSessions(
    trainingCode: string,
    password: string,
  ): Observable<TrainingSessionSummaryDto[]> {
    return this.http.post<TrainingSessionSummaryDto[]>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(trainingCode)}/sessions/list`,
      { password },
    );
  }

  /**
   * What a member sees of their club, from the club code and their own member code: the open
   * sessions and a page of the past ones, plus the `sessionCode` session when asked.
   */
  public getClubView(
    clubCode: string,
    memberCode: string,
    request: TrainingClubViewRequest = {},
  ): Observable<TrainingClubViewDto> {
    let params = new HttpParams();
    if (request.pastOffset) {
      params = params.set('pastOffset', request.pastOffset);
    }
    if (request.sessionCode) {
      params = params.set('sessionCode', request.sessionCode);
    }
    return this.http.get<TrainingClubViewDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(clubCode)}/members/${encodeURIComponent(memberCode)}/club-view`,
      { params },
    );
  }

  /** Includes or leaves out a session of every season's statistics. */
  public setSessionCountsInStats(
    sessionCode: string,
    password: string,
    countsInStats: boolean,
  ): Observable<TrainingSessionSummaryDto> {
    return this.http.post<TrainingSessionSummaryDto>(
      `${this.apiBaseUrl}/trainings/sessions/${encodeURIComponent(sessionCode)}/counts-in-stats`,
      { password, countsInStats },
    );
  }

  public getSessionPublic(sessionCode: string): Observable<TrainingSessionPublicDto> {
    return this.http.get<TrainingSessionPublicDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}`,
    );
  }

  public getSessionAdmin(
    sessionCode: string,
    password: string,
  ): Observable<TrainingSessionAdminDto> {
    return this.http.post<TrainingSessionAdminDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/admin-access`,
      { password },
    );
  }

  public closeSession(sessionCode: string, password: string): Observable<TrainingSessionAdminDto> {
    return this.http.post<TrainingSessionAdminDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/close`,
      { password },
    );
  }

  public checkinParticipant(
    sessionCode: string,
    password: string,
    memberId?: string,
    name?: string,
  ): Observable<TrainingSessionAdminDto> {
    return this.http.post<TrainingSessionAdminDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/checkin`,
      { password, memberId, name },
    );
  }

  public removeParticipant(
    sessionCode: string,
    participantId: string,
    password: string,
  ): Observable<TrainingSessionAdminDto> {
    return this.http.delete<TrainingSessionAdminDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/participants/${participantId}`,
      { body: { password } },
    );
  }

  public getClubLeaderboard(sessionCode: string): Observable<TrainingClubLeaderboardEntryDto[]> {
    return this.http.get<TrainingClubLeaderboardEntryDto[]>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/club-leaderboard`,
    );
  }

  public getLeaderboard(sessionCode: string): Observable<TrainingLeaderboardEntryDto[]> {
    return this.http.get<TrainingLeaderboardEntryDto[]>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/leaderboard`,
    );
  }

  // ---------------- Teams ----------------
  public createTeam(
    sessionCode: string,
    password: string,
    participantIds: string[],
    name?: string,
  ): Observable<TrainingSessionAdminDto> {
    return this.http.post<TrainingSessionAdminDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/teams`,
      { password, participantIds, name },
    );
  }

  public dissolveTeam(
    sessionCode: string,
    teamId: string,
    password: string,
  ): Observable<TrainingSessionAdminDto> {
    return this.http.delete<TrainingSessionAdminDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/teams/${teamId}`,
      { body: { password } },
    );
  }

  // ---------------- Rounds ----------------
  public generateRound(sessionCode: string, password: string): Observable<TrainingRoundDto> {
    return this.http.post<TrainingRoundDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/rounds`,
      { password },
    );
  }

  /** Cancels the latest round; `confirmLoseScores` accepts that begun matches lose their score. */
  public cancelLastRound(
    sessionCode: string,
    password: string,
    confirmLoseScores: boolean,
  ): Observable<TrainingRoundCancelledDto> {
    return this.http.delete<TrainingRoundCancelledDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/rounds/last`,
      { body: { password, confirmLoseScores } },
    );
  }

  public listRounds(sessionCode: string): Observable<TrainingRoundDto[]> {
    return this.http.get<TrainingRoundDto[]>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/rounds`,
    );
  }

  public getRound(sessionCode: string, roundNumber: number): Observable<TrainingRoundDto> {
    return this.http.get<TrainingRoundDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/rounds/${roundNumber}`,
    );
  }

  // ---------------- Participant view ----------------
  public getCurrentMatch(
    sessionCode: string,
    participantCode: string,
  ): Observable<TrainingCurrentMatchDto> {
    return this.http.get<TrainingCurrentMatchDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/participants/${participantCode}/current-match`,
    );
  }

  public getHistory(sessionCode: string, participantCode: string): Observable<TrainingMatchDto[]> {
    return this.http.get<TrainingMatchDto[]>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/participants/${participantCode}/history`,
    );
  }

  // ---------------- Matches / score ----------------
  public startMatch(
    sessionCode: string,
    matchId: string,
    participantCode: string,
  ): Observable<TrainingMatchDto> {
    return this.http.post<TrainingMatchDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/matches/${matchId}/start`,
      { participantCode },
    );
  }

  public updateScore(
    sessionCode: string,
    matchId: string,
    participantCode: string,
    scoreA: number,
    scoreB: number,
    previous: Nullable<ExpectedScore> = null,
  ): Observable<TrainingMatchDto> {
    return this.http.patch<TrainingMatchDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/matches/${matchId}/score`,
      { participantCode, scoreA, scoreB, ...previousScoreBody(previous) },
    );
  }

  public validateMatch(
    sessionCode: string,
    matchId: string,
    participantCode: string,
    opponentParticipantCode: string,
    seen: Nullable<ExpectedScore> = null,
  ): Observable<TrainingMatchDto> {
    return this.http.post<TrainingMatchDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/matches/${matchId}/validate`,
      { participantCode, opponentParticipantCode, ...previousScoreBody(seen) },
    );
  }

  public adminUpdateScore(
    sessionCode: string,
    matchId: string,
    password: string,
    scoreA: number,
    scoreB: number,
  ): Observable<TrainingMatchDto> {
    return this.http.patch<TrainingMatchDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/matches/${matchId}/score/admin`,
      { password, scoreA, scoreB },
    );
  }
}
