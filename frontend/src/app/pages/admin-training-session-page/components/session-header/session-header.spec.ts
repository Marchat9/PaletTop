import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingSessionAdminDto } from 'src/app/store/training/training.models';
import { SessionHeader } from './session-header';

function session(name: string | null): TrainingSessionAdminDto {
  return {
    id: 's1',
    code: '1234',
    name,
    trainingCode: 'LAITON',
    date: '2026-10-15T18:30:00.000Z',
    status: 'OPEN',
    playersPerTeam: 2,
    allowedTeamSizes: [2],
    preferTargetTeamSize: false,
    plateCount: 4,
    teamComposition: 'RANDOM',
    pointsPerGame: 13,
    avoidSamePartnerConsecutive: true,
    avoidSameOpponentConsecutive: true,
  } as unknown as TrainingSessionAdminDto;
}

registerLocaleData(localeFr);

function render(name: string | null) {
  TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'fr-FR' }] });
  const fixture = TestBed.createComponent(SessionHeader);
  fixture.componentRef.setInput('session', session(name));
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  return {
    title: element.querySelector('h1')?.textContent?.trim(),
    eyebrow: element.querySelector('.eyebrow')?.textContent?.trim(),
  };
}

describe('SessionHeader', () => {
  it('titles the session with its name and keeps the date visible', () => {
    const { title, eyebrow } = render('Tournoi du jeudi');

    expect(title).toBe('Tournoi du jeudi');
    expect(eyebrow).toContain('15 octobre 2026');
  });

  it('titles an unnamed session with its date alone', () => {
    const { title, eyebrow } = render(null);

    expect(title).toContain('15 octobre 2026');
    expect(title).not.toMatch(/\d{1,2}[:h]\d{2}/);
    expect(eyebrow).toBe("Séance d'entraînement");
  });
});

describe('SessionHeader spectator button', () => {
  it('asks to open the spectator screen instead of telling players to use the session code', () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'fr-FR' }] });
    const fixture = TestBed.createComponent(SessionHeader);
    fixture.componentRef.setInput('session', session(null));
    const requested = vi.fn();
    fixture.componentInstance.spectatorRequested.subscribe(requested);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).not.toContain('Chaque joueur se connecte');
    const button = Array.from(element.querySelectorAll('app-button')).find((b) =>
      b.textContent?.includes('Spectateur'),
    );
    (button?.querySelector('.button') as HTMLElement).click();

    expect(requested).toHaveBeenCalledOnce();
  });
});
