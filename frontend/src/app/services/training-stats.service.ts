import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import {
  TrainingClubRankingDto,
  TrainingMemberStatsDto,
  TrainingSeasonDto,
  TrainingSeasonInput,
} from 'src/app/store/training/training.models';

@Injectable({
  providedIn: 'root',
})
export class TrainingStatsService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.backBaseApiUrl;

  /** `seasonId`: a season id or `all`; the newest season when absent. */
  public getClubRanking(
    code: string,
    password: string,
    seasonId?: string,
  ): Observable<TrainingClubRankingDto> {
    return this.http.post<TrainingClubRankingDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/club-leaderboard`,
      { password, seasonId },
    );
  }

  /** Returns every season of the training. */
  public createSeason(
    code: string,
    password: string,
    input: TrainingSeasonInput,
  ): Observable<TrainingSeasonDto[]> {
    return this.http.post<TrainingSeasonDto[]>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/seasons`,
      { password, ...input },
    );
  }

  /** Returns every season of the training. */
  public updateSeason(
    code: string,
    password: string,
    seasonId: string,
    input: TrainingSeasonInput,
  ): Observable<TrainingSeasonDto[]> {
    return this.http.patch<TrainingSeasonDto[]>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/seasons/${encodeURIComponent(seasonId)}`,
      { password, ...input },
    );
  }

  /** Returns every season of the training. */
  public deleteSeason(
    code: string,
    password: string,
    seasonId: string,
  ): Observable<TrainingSeasonDto[]> {
    return this.http.delete<TrainingSeasonDto[]>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/seasons/${encodeURIComponent(seasonId)}`,
      { body: { password } },
    );
  }

  public getMemberStats(
    code: string,
    password: string,
    memberId: string,
    seasonId?: string,
  ): Observable<TrainingMemberStatsDto> {
    return this.http.post<TrainingMemberStatsDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/members/${memberId}/stats`,
      { password, seasonId },
    );
  }

  /**
   * The player's own statistics: the member comes from the participant code. Without `seasonId`,
   * the season of the participant's session.
   */
  public getOwnStats(
    sessionCode: string,
    participantCode: string,
    seasonId?: string,
  ): Observable<TrainingMemberStatsDto> {
    const params = seasonId ? new HttpParams().set('seasonId', seasonId) : undefined;
    return this.http.get<TrainingMemberStatsDto>(
      `${this.apiBaseUrl}/trainings/sessions/${sessionCode}/participants/${participantCode}/stats`,
      { params },
    );
  }

  /** A club member's statistics, read from the club and member codes. */
  public getClubMemberStats(
    clubCode: string,
    memberCode: string,
    seasonId?: string,
  ): Observable<TrainingMemberStatsDto> {
    const params = seasonId ? new HttpParams().set('seasonId', seasonId) : undefined;
    return this.http.get<TrainingMemberStatsDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(clubCode)}/members/${encodeURIComponent(memberCode)}/stats`,
      { params },
    );
  }

  /** The club ranking of a season, read from the club and member codes of a player. */
  public getClubMemberRanking(
    clubCode: string,
    memberCode: string,
    seasonId?: string,
  ): Observable<TrainingClubRankingDto> {
    const params = seasonId ? new HttpParams().set('seasonId', seasonId) : undefined;
    return this.http.get<TrainingClubRankingDto>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(clubCode)}/members/${encodeURIComponent(memberCode)}/club-ranking`,
      { params },
    );
  }
}
