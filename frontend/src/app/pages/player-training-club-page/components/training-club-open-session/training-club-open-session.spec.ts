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
  const joined: TrainingClubViewSessionDto[] = [];
  const watched: TrainingClubViewSessionDto[] = [];
  fixture.componentInstance.joined.subscribe((value) => joined.push(value));
  fixture.componentInstance.watched.subscribe((value) => watched.push(value));
  return { host: fixture.nativeElement as HTMLElement, joined, watched };
}

function buttonLabelled(host: HTMLElement, title: string): HTMLElement | undefined {
  return Array.from(host.querySelectorAll<HTMLElement>('app-button .button')).find((button) =>
    button.textContent?.includes(title),
  );
}

describe('TrainingClubOpenSession', () => {
  it('shows the status, the label and the participants count', () => {
    const { host } = setup();

    expect(host.textContent).toContain('Ouverte');
    expect(host.textContent).toContain('Tournoi du jeudi');
    expect(host.querySelector('.participants')?.textContent).toContain('6 joueurs inscrits');
  });

  it('uses the singular for one participant', () => {
    const { host } = setup({ ...SESSION, participantsCount: 1 });

    expect(host.querySelector('.participants')?.textContent).toContain('1 joueur inscrit');
    expect(host.querySelector('.participants')?.textContent).not.toContain('joueurs');
  });

  it('labels an unnamed session by its day alone', () => {
    const { host } = setup({ ...SESSION, name: null });

    expect(host.querySelector('.label')?.textContent).toContain('jeu. 17/12');
    expect(host.querySelector('.label')?.textContent).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it('emits the session when joined', () => {
    const { host, joined } = setup();

    buttonLabelled(host, 'Rejoindre')?.click();

    expect(joined).toEqual([SESSION]);
  });

  it('emits the session when watched', () => {
    const { host, watched } = setup();

    buttonLabelled(host, 'Spectateur')?.click();

    expect(watched).toEqual([SESSION]);
  });
});
