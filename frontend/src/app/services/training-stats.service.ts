import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import {
  StartManualSeasonInput,
  TrainingClubRankingDto,
  TrainingMemberStatsDto,
  TrainingSeasonDto,
} from 'src/app/store/training/training.models';

/** Body of a manual season: the optional fields are left out rather than sent as null. */
interface StartManualSeasonBody {
  password: string;
  startsOn: string;
  endsOn?: string;
  name?: string;
}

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

  /** Returns every season of the training, most recent first. */
  public startManualSeason(
    code: string,
    password: string,
    input: StartManualSeasonInput,
  ): Observable<TrainingSeasonDto[]> {
    const body: StartManualSeasonBody = { password, startsOn: input.startsOn };
    if (input.endsOn) {
      body.endsOn = input.endsOn;
    }
    if (input.name) {
      body.name = input.name;
    }
    return this.http.post<TrainingSeasonDto[]>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/seasons`,
      body,
    );
  }

  /** Returns every season of the training, most recent first. */
  public resumeAutomaticSeasons(code: string, password: string): Observable<TrainingSeasonDto[]> {
    return this.http.post<TrainingSeasonDto[]>(
      `${this.apiBaseUrl}/trainings/${encodeURIComponent(code)}/seasons/automatic`,
      { password },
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
}
