import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Nullable } from 'src/app/models/nullable.model';

export type SuperAdminLiveItemKind = 'TOURNAMENT' | 'TRAINING_SESSION';

/** An ACTIVE tournament or an OPEN training session, as shown in the live activity banner. */
export interface SuperAdminLiveItemDto {
  kind: SuperAdminLiveItemKind;
  /** Tournament id, or training session id. */
  id: string;
  /** Tournament code, or training session code. */
  code: string;
  /** Tournament name, or the name of the session's training. */
  name: string;
  /** Id of the session's training (super-admin training page); null for a tournament. */
  trainingId: Nullable<string>;
  /** E.g. « Partie 3 · 5/8 matchs validés », « Manche 2 · 1/4 matchs validés ». */
  progressLabel: string;
  /** Validated / total matches of the current round, 0 to 1. */
  progressRatio: number;
  lastActivityAt: Nullable<string>;
  /** No activity for more than 30 minutes. */
  isStale: boolean;
}

/** Live activity and statistics over the whole history (cancelled tournaments and sessions left out). */
export interface SuperAdminDashboardDto {
  /** Validated tournament and training matches, byes excluded. */
  matchesPlayed: number;
  /** Tournament players plus training people who played: counted once per competition. */
  distinctPlayers: number;
  /** Live tournaments with no activity for more than 30 minutes. */
  staleTournaments: number;
  /** Tournaments first, then training sessions; most recently active first in each group. */
  live: SuperAdminLiveItemDto[];
}

@Injectable({ providedIn: 'root' })
export class SuperAdminDashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.backBaseApiUrl;

  public getDashboard(password: string): Observable<SuperAdminDashboardDto> {
    return this.http.post<SuperAdminDashboardDto>(`${this.apiBaseUrl}/super-admin/dashboard`, {
      password,
    });
  }
}
