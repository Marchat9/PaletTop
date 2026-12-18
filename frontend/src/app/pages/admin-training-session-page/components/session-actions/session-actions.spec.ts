import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionGuidedStep } from 'src/app/utils/session-guided-step.util';
import { SessionActions } from './session-actions';

type Inputs = Partial<Record<string, unknown>>;

function setup(step: SessionGuidedStep | null, inputs: Inputs = {}) {
  const fixture = TestBed.createComponent(SessionActions);
  fixture.componentRef.setInput('step', step);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, host };
}

const buttons = (host: HTMLElement) =>
  Array.from(host.querySelectorAll<HTMLElement>('app-button')).map((button) => ({
    label: button.textContent?.trim() ?? '',
    disabled: button.querySelector('.button')?.getAttribute('aria-disabled') === 'true',
    element: button,
  }));
const find = (host: HTMLElement, label: string) =>
  buttons(host).find((button) => button.label.includes(label));
const has = (host: HTMLElement, label: string) => !!find(host, label);
const click = (host: HTMLElement, label: string) =>
  find(host, label)?.element.querySelector<HTMLElement>('.button')?.click();

const TEAMS_NOTE = 'Les équipes fixes restent ensemble à chaque round.';

describe('SessionActions', () => {
  describe('cancelling the latest round', () => {
    it('offers it, named after the current round, and emits the request', () => {
      const { fixture, host } = setup('play', { nextRoundNumber: 3, canCancelRound: true });
      const cancelled = vi.fn();
      fixture.componentInstance.cancelRound.subscribe(cancelled);

      click(host, 'Annuler le round 2');

      expect(cancelled).toHaveBeenCalledTimes(1);
    });

    it('is not offered before any round exists', () => {
      const { host } = setup('launch', { nextRoundNumber: 1, canCancelRound: false });

      expect(has(host, 'Annuler le round')).toBe(false);
    });
  });

  describe('welcome', () => {
    it('asks to register players, with « Jouer mes matchs » underneath', () => {
      const { host } = setup('welcome', { participantCount: 0 });

      expect(host.textContent).toContain('Étape 1 sur 5 — Accueillir');
      expect(host.textContent).toContain('Inscrivez les joueurs qui sont là');
      expect(host.textContent).toContain("Aucun joueur n'est inscrit pour l'instant.");
      expect(has(host, 'Inscrire un joueur')).toBe(true);
      expect(has(host, 'Jouer mes matchs')).toBe(true);
    });
  });

  describe('launch', () => {
    const launch = (inputs: Inputs = {}) =>
      setup('launch', {
        participantCount: 12,
        nextRoundNumber: 1,
        canGenerateRound: true,
        ...inputs,
      });

    it('offers « Lancer le round 1 » with every other useful action and the teams note', () => {
      const { host } = launch();

      expect(host.textContent).toContain('Étape 2 sur 5 — Lancer');
      expect(host.textContent).toContain('12 joueurs sont inscrits : lancez le round 1');
      expect(find(host, 'Lancer le round 1')?.disabled).toBe(false);
      for (const label of [
        'Inscrire un joueur en retard',
        'Retirer un joueur',
        'Gérer les équipes fixes',
        'Jouer mes matchs',
      ]) {
        expect(has(host, label)).toBe(true);
      }
      expect(host.textContent).toContain(TEAMS_NOTE);
      expect(host.textContent).toContain('à tout moment, même en plein milieu de la séance');
    });

    // Review focus: too few players keeps the launch greyed, with the existing reason.
    it('keeps the launch disabled with the written reason when it is impossible', () => {
      const { host } = launch({
        participantCount: 2,
        canGenerateRound: false,
        generateBlockedReason: 'Il faut au moins 4 joueurs pour former deux équipes.',
      });

      expect(find(host, 'Lancer le round 1')?.disabled).toBe(true);
      expect(host.textContent).toContain('Il faut au moins 4 joueurs pour former deux équipes.');
    });

    it('emits what the admin asks for', () => {
      const { fixture, host } = launch();
      const spies = {
        generateRound: vi.fn(),
        openCheckin: vi.fn(),
        removePlayer: vi.fn(),
        manageTeams: vi.fn(),
        playMyMatches: vi.fn(),
      };
      for (const [name, spy] of Object.entries(spies)) {
        (fixture.componentInstance as unknown as Record<string, { subscribe: Function }>)[
          name
        ].subscribe(spy);
      }

      click(host, 'Lancer le round 1');
      click(host, 'Inscrire un joueur en retard');
      click(host, 'Retirer un joueur');
      click(host, 'Gérer les équipes fixes');
      click(host, 'Jouer mes matchs');

      for (const spy of Object.values(spies)) {
        expect(spy).toHaveBeenCalledTimes(1);
      }
    });
  });

  describe('play', () => {
    const play = (inputs: Inputs = {}) =>
      setup('play', {
        participantCount: 12,
        nextRoundNumber: 13,
        canGenerateRound: false,
        canCloseSession: false,
        generateBlockedReason:
          'Tous les matchs du round en cours doivent être validés avant de générer le suivant.',
        ...inputs,
      });

    it('greys « Lancer le round 13 » with the reason and keeps « Terminer la séance » in the footer', () => {
      const { host } = play();

      expect(host.textContent).toContain('Étape 3 sur 5 — Jouer');
      expect(host.textContent).toContain('Le round 12 est en cours');
      expect(find(host, 'Lancer le round 13')?.disabled).toBe(true);
      expect(host.textContent).toContain('Tous les matchs du round en cours doivent être validés');
      expect(find(host, 'Terminer la séance')).toBeDefined();
    });

    it('explains under the footer why the closing was refused', () => {
      const { host } = play({ closeError: "Le round 2 n'est pas terminé." });

      expect(host.querySelector('[role="alert"]')?.textContent).toContain(
        "Le round 2 n'est pas terminé.",
      );
    });

    it('shows no alert until the closing was refused', () => {
      expect(play().host.querySelector('[role="alert"]')).toBeNull();
    });

    it('only enables the closing once every match of the round is validated', () => {
      expect(find(play().host, 'Terminer la séance')?.disabled).toBe(true);
      TestBed.resetTestingModule();
      expect(find(play({ canCloseSession: true }).host, 'Terminer la séance')?.disabled).toBe(
        false,
      );
    });
  });

  describe('finish', () => {
    it('makes « Lancer le round N+1 » the main action when a next round is possible', () => {
      const { host } = setup('finish', {
        nextRoundNumber: 13,
        canGenerateRound: true,
        canCloseSession: true,
      });

      expect(host.textContent).toContain('Étape 4 sur 5 — Terminer');
      expect(host.textContent).toContain('Tous les matchs sont joués');
      expect(find(host, 'Lancer le round 13')?.disabled).toBe(false);
      expect(has(host, 'Terminer la séance')).toBe(true);
    });

    it('makes « Terminer la séance » the main action when no next round is possible', () => {
      const { fixture, host } = setup('finish', {
        nextRoundNumber: 13,
        canGenerateRound: false,
        canCloseSession: true,
      });
      const close = vi.fn();
      fixture.componentInstance.closeSession.subscribe(close);

      expect(has(host, 'Lancer le round')).toBe(false);
      click(host, 'Terminer la séance');
      expect(close).toHaveBeenCalledTimes(1);
    });
  });

  describe('done', () => {
    it('leads to the rankings and offers nothing that edits the session', () => {
      const { fixture, host } = setup('done', { adminIsParticipant: false });
      const session = vi.fn();
      const club = vi.fn();
      const back = vi.fn();
      fixture.componentInstance.showSessionRanking.subscribe(session);
      fixture.componentInstance.showClubRanking.subscribe(club);
      fixture.componentInstance.backToTraining.subscribe(back);

      expect(host.textContent).toContain('Étape 5 sur 5 — Terminée');
      expect(host.textContent).toContain('La séance est terminée');
      expect(host.textContent).toContain('Plus aucun joueur ne peut être inscrit');
      for (const forbidden of [
        'Inscrire un joueur',
        'Retirer un joueur',
        'Gérer les équipes fixes',
        'Lancer le round',
        'Terminer la séance',
        'Jouer mes matchs',
      ]) {
        expect(has(host, forbidden)).toBe(false);
      }
      click(host, 'Voir le classement de la séance');
      click(host, 'Voir le classement du club');
      click(host, "Revenir au groupe d'entraînement");
      expect(session).toHaveBeenCalledTimes(1);
      expect(club).toHaveBeenCalledTimes(1);
      expect(back).toHaveBeenCalledTimes(1);
    });
  });

  it('shows nothing for a cancelled session', () => {
    expect(setup(null).host.querySelector('app-guided-step')).toBeNull();
  });

  describe('« Jouer mes matchs »', () => {
    it('stays clickable when the admin is not registered as a player', () => {
      const { host } = setup('launch', {
        participantCount: 12,
        nextRoundNumber: 1,
        adminIsParticipant: false,
        playMyMatchesDisabled: true,
      });

      expect(find(host, 'Jouer mes matchs')?.disabled).toBe(false);
    });

    it('is disabled when the admin plays but has nothing to play', () => {
      const { host } = setup('launch', {
        participantCount: 12,
        nextRoundNumber: 1,
        adminIsParticipant: true,
        playMyMatchesDisabled: true,
      });

      expect(find(host, 'Jouer mes matchs')?.disabled).toBe(true);
    });
  });

  describe('highlighted closing', () => {
    beforeEach(() => {
      // jsdom has no scrollIntoView.
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        value: vi.fn(),
        configurable: true,
      });
    });
    afterEach(() => {
      delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    });

    const highlighted = (step: SessionGuidedStep, inputs: Inputs = {}) =>
      setup(step, { highlightClose: true, nextRoundNumber: 2, canGenerateRound: true, ...inputs });

    it('draws nothing more unless the admin came for it', () => {
      const { host } = setup('play', { nextRoundNumber: 2 });

      expect(host.querySelector('.close-highlight')).toBeNull();
    });

    it('says the session can be closed once every match is played', () => {
      const { host } = highlighted('finish', { canCloseSession: true });

      expect(host.querySelector('.close-highlight')?.textContent).toContain(
        'vous pouvez terminer la séance',
      );
      expect(find(host, 'Terminer la séance')?.disabled).toBe(false);
    });

    it('scrolls to the block once the page settled, not while it is still filling in', () => {
      vi.useFakeTimers();
      const scrollIntoView = vi.fn();
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        value: scrollIntoView,
        configurable: true,
      });
      highlighted('play', { canCloseSession: false });

      expect(scrollIntoView).not.toHaveBeenCalled();
      vi.advanceTimersByTime(600);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      vi.useRealTimers();
    });

    it('warns that closing before any round leaves an empty ranking', () => {
      const { host } = highlighted('launch', { canCloseSession: true });

      expect(host.querySelector('.close-highlight')?.textContent).toContain(
        'classement restera vide',
      );
    });

    it('explains what is missing while matches are still to play', () => {
      const { host } = highlighted('play', { canCloseSession: false });

      expect(host.querySelector('.close-highlight')?.textContent).toContain('il reste des matchs');
      expect(find(host, 'Terminer la séance')?.disabled).toBe(true);
    });

    it('emits the closing request from the highlighted button', () => {
      const { fixture, host } = highlighted('play', { canCloseSession: true });
      const closed = vi.fn();
      fixture.componentInstance.closeSession.subscribe(closed);

      click(host, 'Terminer la séance');

      expect(closed).toHaveBeenCalledTimes(1);
    });

    it('only tells that a closed session is over', () => {
      const { host } = highlighted('done');

      expect(host.querySelector('.close-highlight')?.textContent).toContain('déjà terminée');
      expect(has(host, 'Terminer la séance')).toBe(false);
    });
  });
});
