import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { TeamRostersDto } from '../models/team-roster.model';

@Injectable({
  providedIn: 'root',
})
export class RosterService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.backBaseApiUrl;

  public getRosters(tournamentCode: string): Observable<TeamRostersDto> {
    return this.http.get<TeamRostersDto>(
      `${this.apiBaseUrl}/tournaments/${encodeURIComponent(tournamentCode)}/rosters`,
    );
  }
}
