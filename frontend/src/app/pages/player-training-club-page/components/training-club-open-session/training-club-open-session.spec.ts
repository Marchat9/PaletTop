import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TrainingClubViewSessionDto } from 'src/app/store/training/training.models';
import { TrainingClubOpenSession } from './training-club-open-session';

const SESSION: TrainingClubViewSessionDto = {
  code: '123456',
  name: 'Tournoi du jeudi',
  date: '2026-12-17T18:30:00.000Z',
  status: 'OPEN',
  participantsCount: 6,
  participated: true,
  participantCode: '4821',
  result: null,
};

function setup(session: TrainingClubViewSessionDto = SESSION) {
  const fixture = TestBed.createComponent(TrainingClubOpenSession);
  fixture.componentRef.setInput('session', session);
  fixture.detectChanges();
  const emitted: TrainingClubViewSessionDto[] = [];
  fixture.componentInstance.joined.subscribe((value) => emitted.push(value));
  return { host: fixture.nativeElement as HTMLElement, emitted };
}

describe('TrainingClubOpenSession', () => {
  it('shows the status, the label and the join button', () => {
    const { host } = setup();

    expect(host.textContent).toContain('Ouverte');
    expect(host.textContent).toContain('Tournoi du jeudi');
    expect(host.querySelector('app-button')?.textContent).toContain('Rejoindre');
  });

  it('labels an unnamed session by its day alone', () => {
    const { host } = setup({ ...SESSION, name: null });

    expect(host.querySelector('.label')?.textContent).toContain('jeu. 17/12');
    expect(host.querySelector('.label')?.textContent).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it('emits the session when joined', () => {
    const { host, emitted } = setup();

    host.querySelector<HTMLElement>('app-button .button')?.click();

    expect(emitted).toEqual([SESSION]);
  });
});
