import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingMemberDto } from 'src/app/store/training/training.models';
import { TrainingGuidedStep } from 'src/app/utils/training-guided-step.util';
import { TrainingNextStep } from './training-next-step';

type Inputs = Partial<Record<string, unknown>>;

const MEMBERS: TrainingMemberDto[] = [
  { id: 'M1', name: 'Alice', code: 'A1' },
  { id: 'M2', name: 'Bruno', code: 'B2' },
];

function setup(step: TrainingGuidedStep, inputs: Inputs = {}) {
  const fixture = TestBed.createComponent(TrainingNextStep);
  fixture.componentRef.setInput('step', step);
  fixture.componentRef.setInput('members', MEMBERS);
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

const clickStep = (host: HTMLElement, label: string) =>
  Array.from(host.querySelectorAll<HTMLElement>('.dot'))
    .find((dot) => dot.getAttribute('aria-label')?.endsWith(label))
    ?.click();

describe('TrainingNextStep', () => {
  describe('navigation', () => {
    it('goes back to any set-up step, whatever the step on screen', () => {
      const { fixture, host } = setup('session', { currentStep: 'session' });
      const selected = vi.fn();
      fixture.componentInstance.selectStep.subscribe(selected);

      clickStep(host, 'Membres');
      clickStep(host, 'Vous');

      expect(selected.mock.calls).toEqual([['members'], ['me']]);
    });

    it('shows every step, and greys the ones the club cannot reach yet', () => {
      const dots = (step: TrainingGuidedStep, members = MEMBERS) =>
        Array.from(
          setup(step, { currentStep: step, members }).host.querySelectorAll<HTMLButtonElement>(
            '.dot',
          ),
        ).map((dot) => dot.disabled);

      expect(dots('members', [])).toEqual([false, true, true, true, true]);
      expect(dots('session')).toEqual([false, false, false, true, true]);
      expect(dots('play')).toEqual([false, false, false, false, true]);
    });

    it('moves from the members to the question about the admin, not past it', () => {
      const { fixture, host } = setup('members', { currentStep: 'me' });
      const selected = vi.fn();
      fixture.componentInstance.selectStep.subscribe(selected);

      click(host, 'Continuer');

      expect(selected).toHaveBeenCalledWith('me');
    });

    it('lets the admin hide the guide from any step', () => {
      for (const step of ['members', 'me', 'session', 'play'] as const) {
        const { fixture, host } = setup(step, { currentStep: step });
        const hidden = vi.fn();
        fixture.componentInstance.hideGuide.subscribe(hidden);

        click(host, 'Masquer le guide');

        expect(hidden).toHaveBeenCalledTimes(1);
      }
    });

    it('shows the admin already chosen when going back to the step about them', () => {
      const { host } = setup('me', { currentStep: 'session', adminMemberId: 'M2' });

      expect(find(host, "C'est moi : Bruno")?.disabled).toBe(false);
      const chips = Array.from(host.querySelectorAll<HTMLElement>('.member-chip'));
      expect(chips.map((chip) => chip.getAttribute('aria-checked'))).toEqual(['false', 'true']);
      expect(chips[1].classList).toContain('is-picked');
    });
  });

  describe('members', () => {
    it('asks to add members, with nothing else to do yet', () => {
      const { host } = setup('members', { members: [] });

      expect(host.textContent).toContain('Étape 1 sur 5 — Membres');
      expect(host.textContent).toContain('Ajoutez les membres de votre club');
      // The card's own action, and « Masquer le guide » next to the steps.
      expect(host.querySelectorAll('section app-button')).toHaveLength(2);
      expect(has(host, 'Ajouter des membres')).toBe(true);
    });

    it('sends the admin to the field of the members card', () => {
      const { fixture, host } = setup('members', { members: [] });
      const wanted = vi.fn();
      fixture.componentInstance.goToRoster.subscribe(wanted);

      click(host, 'Ajouter des membres');

      expect(wanted).toHaveBeenCalledTimes(1);
    });
  });

  describe('me', () => {
    it("keeps « C'est moi » disabled until a member is picked", () => {
      const { host } = setup('me');

      expect(host.textContent).toContain('Étape 2 sur 5 — Vous');
      expect(find(host, "C'est moi")?.disabled).toBe(true);
    });

    it('emits the picked member', () => {
      const { fixture, host } = setup('me');
      const picked = vi.fn();
      fixture.componentInstance.setAdminMember.subscribe(picked);

      host.querySelectorAll<HTMLElement>('.member-chip')[1].click();
      fixture.detectChanges();
      click(host, "C'est moi : Bruno");

      expect(picked).toHaveBeenCalledWith('M2');
    });

    it('lets the admin say they do not play, or add another member', () => {
      const { fixture, host } = setup('me');
      const skipped = vi.fn();
      const wanted = vi.fn();
      fixture.componentInstance.skipAdminStep.subscribe(skipped);
      fixture.componentInstance.goToRoster.subscribe(wanted);

      click(host, 'Je ne joue pas');
      click(host, 'Ajouter un autre membre');

      expect(skipped).toHaveBeenCalledTimes(1);
      expect(wanted).toHaveBeenCalledTimes(1);
    });
  });

  describe('session', () => {
    it('puts the note about guests above the creation button', () => {
      const { host } = setup('session');
      const text = host.textContent ?? '';

      expect(text).toContain('Étape 3 sur 5 — Séance');
      expect(text.indexOf('joueurs invités')).toBeLessThan(text.indexOf('Créer une séance'));
    });

    it('offers to change the admin and to add members', () => {
      const { fixture, host } = setup('session');
      const selected = vi.fn();
      fixture.componentInstance.selectStep.subscribe(selected);

      click(host, "Modifier l'admin");

      expect(selected).toHaveBeenCalledWith('me');
      expect(has(host, 'Ajouter des membres')).toBe(true);
    });
  });

  describe('play', () => {
    it('names the open session and offers to resume or close it', () => {
      const { fixture, host } = setup('play', {
        openSessionLabel: 'Vendredi 18/12/2026 · 8 participants',
      });
      const resumed = vi.fn();
      const closed = vi.fn();
      fixture.componentInstance.openSession.subscribe(resumed);
      fixture.componentInstance.closeSession.subscribe(closed);

      expect(host.textContent).toContain('Vendredi 18/12/2026 · 8 participants');
      click(host, 'Reprendre la séance');
      click(host, 'Clôturer la séance');

      expect(resumed).toHaveBeenCalledTimes(1);
      expect(closed).toHaveBeenCalledTimes(1);
    });
  });

  describe('done', () => {
    it('does not talk about a first session, as clubs may have many', () => {
      const { host } = setup('done');

      expect(host.textContent).toContain('Étape 5 sur 5 — Prêt');
      expect(host.textContent).not.toContain('première séance');
    });

    it('offers the next actions and hiding the guide', () => {
      const { fixture, host } = setup('done');
      const hidden = vi.fn();
      fixture.componentInstance.hideGuide.subscribe(hidden);

      for (const label of [
        'Voir le classement du club',
        'Créer la prochaine séance',
        'Ajouter des membres',
        'Gérer les saisons',
      ]) {
        expect(has(host, label)).toBe(true);
      }
      click(host, 'Masquer le guide');

      expect(hidden).toHaveBeenCalledTimes(1);
    });
  });
});
