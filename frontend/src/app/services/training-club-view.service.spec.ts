import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it } from 'vitest';
import { environment } from 'src/environments/environment';
import { TrainingService } from './training.service';
import { TrainingStatsService } from './training-stats.service';

describe('club view services', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return TestBed.inject(HttpTestingController);
  }

  it('getClubView reads the club view of the member', () => {
    const http = setup();
    TestBed.inject(TrainingService).getClubView('PALET-LYON', '6195').subscribe();

    const request = http.expectOne(
      `${environment.backBaseApiUrl}/trainings/PALET-LYON/members/6195/club-view`,
    );
    expect(request.request.method).toBe('GET');
  });

  it('getClubView sends the page offset and the session to focus on only when given', () => {
    const http = setup();
    const service = TestBed.inject(TrainingService);

    service.getClubView('PALET-LYON', '6195').subscribe();
    service.getClubView('PALET-LYON', '6195', { pastOffset: 20, sessionCode: 'S1' }).subscribe();

    const base = `${environment.backBaseApiUrl}/trainings/PALET-LYON/members/6195/club-view`;
    const [first, second] = http.match((request) => request.url === base);
    expect(first.request.params.keys()).toEqual([]);
    expect(second.request.params.get('pastOffset')).toBe('20');
    expect(second.request.params.get('sessionCode')).toBe('S1');
  });

  it('getClubView encodes the codes', () => {
    const http = setup();
    TestBed.inject(TrainingService).getClubView('A/B C', '6/1').subscribe();

    http.expectOne(`${environment.backBaseApiUrl}/trainings/A%2FB%20C/members/6%2F1/club-view`);
  });

  it('getClubMemberStats asks the season only when given', () => {
    const http = setup();
    const service = TestBed.inject(TrainingStatsService);

    service.getClubMemberStats('PALET-LYON', '6195').subscribe();
    service.getClubMemberStats('PALET-LYON', '6195', 'all').subscribe();

    const base = `${environment.backBaseApiUrl}/trainings/PALET-LYON/members/6195/stats`;
    const requests = http.match((request) => request.url === base);
    expect(requests.map((request) => request.request.method)).toEqual(['GET', 'GET']);
    expect(requests[0].request.params.has('seasonId')).toBe(false);
    expect(requests[1].request.params.get('seasonId')).toBe('all');
  });

  it('getClubMemberRanking asks the season only when given', () => {
    const http = setup();
    const service = TestBed.inject(TrainingStatsService);

    service.getClubMemberRanking('PALET-LYON', '6195').subscribe();
    service.getClubMemberRanking('PALET-LYON', '6195', 'all').subscribe();

    const base = `${environment.backBaseApiUrl}/trainings/PALET-LYON/members/6195/club-ranking`;
    const requests = http.match((request) => request.url === base);
    expect(requests.map((request) => request.request.method)).toEqual(['GET', 'GET']);
    expect(requests[0].request.params.has('seasonId')).toBe(false);
    expect(requests[1].request.params.get('seasonId')).toBe('all');
  });
});
