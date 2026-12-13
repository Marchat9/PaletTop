import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { PlayerMatchView } from 'src/app/models/player-match-view.model';
import { PlayerMatchCard } from './player-match-card';

function buildMatch(overrides: Partial<PlayerMatchView> = {}): PlayerMatchView {
  return {
    id: 'm1',
    status: 'ONGOING',
    isBye: false,
    myLabel: 'Jean · Marie',
    opponentLabel: 'Luc · Claire',
    myScore: 0,
    opponentScore: 0,
    iAmTeamA: true,
    startedAt: null,
    finishedAt: null,
    subtitle: 'Round 3',
    ...overrides,
  };
}

function setup(match: PlayerMatchView | null, inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(PlayerMatchCard);
  fixture.componentRef.setInput('match', match);
  fixture.componentRef.setInput('pointsPerGame', 13);
  Object.entries(inputs).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
  fixture.detectChanges();
  return fixture;
}

function element(fixture: ComponentFixture<PlayerMatchCard>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

/** The "+" of the first `app-score-number` of the card, that is, my score. */
function incrementMyScore(fixture: ComponentFixture<PlayerMatchCard>): void {
  element(fixture).querySelector<HTMLElement>('#my-score .increment-button')!.click();
  fixture.detectChanges();
}

describe('PlayerMatchCard once the match is validated', () => {
  const validatedTexts = {
    title: 'En attente des autres matchs',
    message: "L'organisateur prépare la suite. Vous n'avez rien à faire.",
  };
  const text = (fixture: ComponentFixture<PlayerMatchCard>): string =>
    (element(fixture).textContent ?? '').replace(/\s+/g, ' ');
  const validated = (myScore: number, opponentScore: number) =>
    buildMatch({ status: 'VALIDATED', myScore, opponentScore });

  it('folds the score and says what happens next', () => {
    const fixture = setup(validated(13, 7), { validatedTexts });

    expect(text(fixture)).toContain('Score validé · Victoire');
    expect(text(fixture)).toContain('13 – 7');
    expect(text(fixture)).toContain('Jean · Marie');
    expect(text(fixture)).toContain('Luc · Claire');
    expect(text(fixture)).toContain(validatedTexts.title);
    expect(text(fixture)).toContain(validatedTexts.message);
    expect(element(fixture).querySelector('app-score-number')).toBeNull();
  });

  it('names a defeat', () => {
    expect(text(setup(validated(7, 13), { validatedTexts }))).toContain('Score validé · Défaite');
  });

  it('names no winner on a draw', () => {
    const result = text(setup(validated(8, 8), { validatedTexts }));
    expect(result).toContain('Score validé');
    expect(result).not.toContain('Victoire');
    expect(result).not.toContain('Défaite');
  });

  it('keeps the score table without a wait message (training)', () => {
    const fixture = setup(validated(13, 7));
    expect(element(fixture).querySelectorAll('app-score-number')).toHaveLength(2);
  });

  it('leaves an unvalidated match and a bye as they are', () => {
    const ended = setup(buildMatch({ status: 'ENDED', myScore: 13 }), { validatedTexts });
    expect(element(ended).querySelectorAll('app-score-number')).toHaveLength(2);

    const bye = setup(buildMatch({ status: 'VALIDATED', isBye: true }), { validatedTexts });
    expect(text(bye)).not.toContain(validatedTexts.title);
  });
});

describe('PlayerMatchCard', () => {
  it('affiche le nombre de points du match, celui de la finale quand il diffère', () => {
    const fixture = setup(buildMatch());
    expect(element(fixture).querySelector('.points-pill')?.textContent?.trim()).toBe('13 points');

    fixture.componentRef.setInput('pointsPerGame', 15);
    fixture.detectChanges();
    expect(element(fixture).querySelector('.points-pill')?.textContent?.trim()).toBe('15 points');
  });

  it('émet les deux scores dans le sens du joueur', () => {
    const fixture = setup(buildMatch({ myScore: 4, opponentScore: 7 }));
    const emitted = vi.fn();
    fixture.componentInstance.scoreChange.subscribe(emitted);

    incrementMyScore(fixture);

    expect(emitted).toHaveBeenCalledWith({ myScore: 5, opponentScore: 7 });
  });

  it('attend que le serveur ait enregistré le score final pour ouvrir la validation', () => {
    const fixture = setup(buildMatch({ myScore: 12, opponentScore: 9 }));

    incrementMyScore(fixture);

    expect(element(fixture).querySelector('.match-card__validate')).toBeNull();
    expect(element(fixture).querySelector('.match-card__saving')).not.toBeNull();

    fixture.componentRef.setInput(
      'match',
      buildMatch({ status: 'ENDED', myScore: 13, opponentScore: 9 }),
    );
    fixture.detectChanges();

    expect(element(fixture).querySelector('.match-card__validate')).not.toBeNull();
    expect(element(fixture).querySelector('.match-card__saving')).toBeNull();
  });

  it('ne reste pas sur « Enregistrement » quand le score final n’a pas pu être enregistré', () => {
    const fixture = setup(buildMatch({ myScore: 12, opponentScore: 9 }));

    incrementMyScore(fixture);
    fixture.componentRef.setInput('scoreError', 'Erreur réseau');
    fixture.detectChanges();

    expect(element(fixture).querySelector('.match-card__saving')).toBeNull();
    expect(element(fixture).querySelector('.error-hint')?.textContent).toContain('Erreur réseau');
  });

  it('propose de démarrer un match qui ne l’est pas encore', () => {
    const fixture = setup(buildMatch({ status: 'PENDING' }));
    const started = vi.fn();
    fixture.componentInstance.startMatch.subscribe(started);

    element(fixture).querySelector<HTMLElement>('.match-card__action .button')!.click();

    expect(started).toHaveBeenCalled();
  });

  it('retire le démarrage quand l’épreuve est close', () => {
    const fixture = setup(buildMatch({ status: 'PENDING' }), { scoringLocked: true });

    expect(element(fixture).querySelector('.match-card__action')).toBeNull();
  });

  it('fige la saisie du score quand l’épreuve est close', () => {
    const fixture = setup(buildMatch({ myScore: 4, opponentScore: 7 }), { scoringLocked: true });
    const emitted = vi.fn();
    fixture.componentInstance.scoreChange.subscribe(emitted);

    incrementMyScore(fixture);

    expect(emitted).not.toHaveBeenCalled();
  });

  it('fige la saisie du score pendant la resynchronisation, puis la rend', () => {
    const fixture = setup(buildMatch({ myScore: 2, opponentScore: 4 }), { syncing: true });
    const emitted = vi.fn();
    fixture.componentInstance.scoreChange.subscribe(emitted);

    incrementMyScore(fixture);
    expect(emitted).not.toHaveBeenCalled();
    expect(element(fixture).querySelector('.sync-hint')).not.toBeNull();

    fixture.componentRef.setInput('match', buildMatch({ myScore: 3, opponentScore: 4 }));
    fixture.componentRef.setInput('syncing', false);
    fixture.detectChanges();
    incrementMyScore(fixture);

    expect(emitted).toHaveBeenCalledWith({ myScore: 4, opponentScore: 4 });
    expect(element(fixture).querySelector('.sync-hint')).toBeNull();
  });

  it('laisse valider un score déjà enregistré même une fois l’épreuve close', () => {
    const fixture = setup(buildMatch({ status: 'ENDED', myScore: 13, opponentScore: 9 }), {
      scoringLocked: true,
    });
    const validated = vi.fn();
    fixture.componentInstance.validateMatch.subscribe(validated);

    const input = element(fixture).querySelector<HTMLInputElement>('.validate-form input')!;
    input.value = '4821';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    element(fixture).querySelector<HTMLElement>('.match-card__validate .button')!.click();

    expect(validated).toHaveBeenCalledWith('4821');
  });

  // Enter (desktop or mobile keyboard) validates, just like pressing the button.
  it('valide au clavier avec la touche Entrée quand le code est complet', () => {
    const fixture = setup(buildMatch({ status: 'ENDED', myScore: 13, opponentScore: 9 }), {
      scoringLocked: true,
    });
    const validated = vi.fn();
    fixture.componentInstance.validateMatch.subscribe(validated);

    const form = element(fixture).querySelector<HTMLElement>('.validate-form')!;
    const input = form.querySelector<HTMLInputElement>('input')!;

    // Incomplete code: Enter does nothing (the button would be disabled).
    input.value = '12';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(validated).not.toHaveBeenCalled();

    // Complete code: Enter validates.
    input.value = '4821';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(validated).toHaveBeenCalledWith('4821');
  });

  it('annonce le repos sans proposer de score', () => {
    const fixture = setup(buildMatch({ isBye: true, status: 'PENDING' }), {
      byeTexts: { title: 'Au repos', message: 'Vous ne jouez pas ce round.' },
    });

    expect(element(fixture).textContent).toContain('Au repos');
    expect(element(fixture).querySelector('.match-card__scoreboard')).toBeNull();
  });

  it('n’annonce plus d’attente une fois l’exemption validée, même sans gain', () => {
    const byeTexts = {
      title: 'Exempté',
      message: 'Votre équipe est exemptée pour ce round.',
      awardLabel: null,
      pendingLabel: 'En attente de confirmation',
    };
    const pending = setup(buildMatch({ isBye: true, status: 'PENDING' }), { byeTexts });
    const validated = setup(buildMatch({ isBye: true, status: 'VALIDATED' }), { byeTexts });

    expect(element(pending).querySelector('.bye-pending')).not.toBeNull();
    expect(element(validated).querySelector('.bye-pending')).toBeNull();
  });

  it('garde sa boîte pour accueillir l’état fourni par la page', () => {
    const fixture = setup(null);

    expect(element(fixture).querySelector('.match-card')).toBeNull();
    expect(element(fixture).querySelector('.match-card-empty')).not.toBeNull();
  });

  it('habille la boîte en fin d’épreuve', () => {
    const fixture = setup(null, { emptyTone: 'celebration' });

    expect(element(fixture).querySelector('.match-card-empty--celebration')).not.toBeNull();
  });
});

describe('PlayerMatchCard player names', () => {
  const match = (overrides: Partial<PlayerMatchView> = {}) =>
    buildMatch({
      myPlayers: ['Ana', 'Abel'],
      opponentPlayers: ['Bob', 'Brice'],
      ...overrides,
    });

  it('lists them under both teams', () => {
    const text = element(setup(match())).textContent ?? '';
    ['Ana', 'Abel', 'Bob', 'Brice'].forEach((name) => expect(text).toContain(name));
  });

  it('keeps them on the folded result', () => {
    const fixture = setup(match({ status: 'VALIDATED' }), {
      validatedTexts: { title: 'Attente', message: 'Rien à faire.' },
    });
    expect(element(fixture).querySelector('.result')?.textContent).toContain('Brice');
  });
});
