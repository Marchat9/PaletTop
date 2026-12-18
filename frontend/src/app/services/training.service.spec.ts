import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it } from 'vitest';
import { TrainingSessionConfigurationDto } from 'src/app/store/training/training.models';
import { environment } from 'src/environments/environment';
import { TrainingService } from './training.service';

const configuration: TrainingSessionConfigurationDto = {
  date: new Date('2026-03-12'),
  playersPerTeam: 2,
  allowedTeamSizes: [2],
  preferTargetTeamSize: false,
  plateCount: 10,
  teamComposition: 'RANDOM',
  avoidSamePartnerConsecutive: true,
  avoidSameOpponentConsecutive: true,
  pointsPerGame: 13,
};

describe('TrainingService.createSession', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return TestBed.inject(HttpTestingController);
  }

  const url = `${environment.backBaseApiUrl}/trainings/LAITON/sessions`;

  it('sends the name only when there is one', () => {
    const http = setup();
    TestBed.inject(TrainingService)
      .createSession('LAITON', 'secret', { ...configuration, name: 'Tournoi du jeudi' })
      .subscribe();

    const body = http.expectOne(url).request.body;
    expect(body.name).toBe('Tournoi du jeudi');
  });

  it('leaves the name out of the body when there is none', () => {
    const http = setup();
    TestBed.inject(TrainingService)
      .createSession('LAITON', 'secret', { ...configuration, name: undefined })
      .subscribe();

    const body = http.expectOne(url).request.body;
    expect('name' in body).toBe(false);
    expect(body.password).toBe('secret');
  });
});
