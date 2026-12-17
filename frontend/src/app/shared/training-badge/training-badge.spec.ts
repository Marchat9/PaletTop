import { By } from '@angular/platform-browser';
import { MatTooltip } from '@angular/material/tooltip';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TrainingBadgeDto } from 'src/app/store/training/training.models';
import {
  TRAINING_BADGE_DEFINITIONS,
  TrainingBadge,
  trainingBadgeTitle,
  trainingBadgeTooltip,
} from './training-badge';

function setup(badge: TrainingBadgeDto, variant: 'mini' | 'full' = 'full') {
  const fixture = TestBed.createComponent(TrainingBadge);
  fixture.componentRef.setInput('badge', badge);
  fixture.componentRef.setInput('variant', variant);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function tooltipOf(badge: TrainingBadgeDto, variant: 'mini' | 'full', selector: string) {
  const fixture = TestBed.createComponent(TrainingBadge);
  fixture.componentRef.setInput('badge', badge);
  fixture.componentRef.setInput('variant', variant);
  fixture.detectChanges();
  const debug = fixture.debugElement.query(By.css(selector));
  const directive = fixture.debugElement.query(By.directive(MatTooltip));
  return {
    element: debug.nativeElement as HTMLElement,
    directive,
    tooltip: directive?.injector.get(MatTooltip),
  };
}

describe('TrainingBadge', () => {
  it('shows the name, the description, the level and the progress to the next tier', () => {
    const element = setup({ key: 'duo', tier: 1, value: 5, next: 10 });

    expect(element.querySelector('.badge')?.classList).toContain('silver');
    expect(element.querySelector('.name')?.textContent?.trim()).toBe('Duo de choc');
    expect(element.querySelector('.description')?.textContent?.trim()).toBe(
      'Victoires avec le partenaire le plus gagnant',
    );
    expect(element.querySelector('.level')?.textContent?.trim()).toBe('II');
    expect(element.querySelector('.progress')?.textContent?.trim()).toBe('5 / 10');
  });

  it('shows a locked badge without a level', () => {
    const element = setup({ key: 'unbeaten', tier: -1, value: 0, next: 1 });

    expect(element.querySelector('.badge')?.classList).toContain('locked');
    expect(element.querySelector('.level')).toBeNull();
    expect(element.querySelector('.progress')?.textContent?.trim()).toBe('0 / 1');
  });

  it('says the top level is reached at gold', () => {
    const element = setup({ key: 'marathon', tier: 2, value: 120, next: null });

    expect(element.querySelector('.badge')?.classList).toContain('gold');
    expect(element.querySelector('.progress')?.textContent?.trim()).toBe('120 · niveau max');
  });

  it('shows only the medal, named for screen readers, in mini', () => {
    const element = setup({ key: 'streak', tier: 0, value: 3, next: 5 }, 'mini');

    const mini = element.querySelector('.mini')!;
    expect(mini.classList).toContain('bronze');
    expect(mini.getAttribute('aria-label')).toBe('En feu · bronze');
    expect(element.querySelector('.name')).toBeNull();
  });

  it('binds the tooltip to the medal in mini, focusable and without a native title', () => {
    const badge: TrainingBadgeDto = { key: 'streak', tier: 0, value: 3, next: 5 };
    const { element, directive, tooltip } = tooltipOf(badge, 'mini', '.mini');

    expect(directive.nativeElement).toBe(element);
    expect(tooltip.message).toBe(trainingBadgeTooltip(badge));
    expect(tooltip.tooltipClass).toBe('training-badge-tooltip');
    expect(element.getAttribute('tabindex')).toBe('0');
    expect(element.getAttribute('aria-label')).toBe('En feu · bronze');
    expect(element.hasAttribute('title')).toBe(false);
  });

  it('binds the tooltip to the badge in full, and says what unlocks a locked one', () => {
    const badge: TrainingBadgeDto = { key: 'unbeaten', tier: -1, value: 0, next: 1 };
    const { element, directive, tooltip } = tooltipOf(badge, 'full', '.badge');

    expect(directive.nativeElement).toBe(element);
    expect(tooltip.message).toBe(trainingBadgeTooltip(badge));
    expect(tooltip.message.startsWith('Invaincu · À débloquer')).toBe(true);
    expect(element.getAttribute('tabindex')).toBe('0');
  });
  it.each([
    ['mini', '.mini'],
    ['full', '.badge'],
  ] as const)(
    'opens the tooltip on a tap in %s, which Material does not do on touch',
    (variant, selector) => {
      const { element, tooltip } = tooltipOf(
        { key: 'streak', tier: 0, value: 3, next: 5 },
        variant,
        selector,
      );
      const show = vi.spyOn(tooltip, 'show');

      element.click();

      expect(tooltip.touchGestures).toBe('off');
      expect(show).toHaveBeenCalledOnce();
    },
  );
});

describe('trainingBadgeTitle', () => {
  it('names the badge with its level', () => {
    expect(trainingBadgeTitle({ key: 'social', tier: 1, value: 10, next: 15 })).toBe(
      'Rassembleur II',
    );
    expect(trainingBadgeTitle({ key: 'king', tier: 2, value: 5, next: null })).toBe(
      'Roi de la soirée III',
    );
  });
});

describe('trainingBadgeTooltip', () => {
  it('explains a silver badge and what is left for gold', () => {
    expect(trainingBadgeTooltip({ key: 'streak', tier: 1, value: 6, next: 8 }).split('\n')).toEqual(
      [
        'En feu · Argent (II)',
        "Meilleure série de victoires consécutives, sur tout l'historique du club. Une défaite remet la série à zéro, mais le record est conservé.",
        'Record : 6 / 8 pour passer Or',
      ],
    );
  });

  it('names the next tier of a bronze badge', () => {
    const lines = trainingBadgeTooltip({ key: 'marathon', tier: 0, value: 30, next: 50 }).split(
      '\n',
    );

    expect(lines[0]).toBe('Marathonien · Bronze (I)');
    expect(lines.at(-1)).toBe('Total : 30 / 50 pour passer Argent');
  });

  it('says what unlocks a locked badge', () => {
    const lines = trainingBadgeTooltip({ key: 'unbeaten', tier: -1, value: 0, next: 1 }).split(
      '\n',
    );

    expect(lines[0]).toBe('Invaincu · À débloquer');
    expect(lines.at(-1)).toBe('Total : 0 / 1 pour débloquer Bronze');
  });

  it('calls the streak a record and the duo its best, since neither is a running total', () => {
    const last = (badge: TrainingBadgeDto) => trainingBadgeTooltip(badge).split('\n').at(-1);

    expect(last({ key: 'streak', tier: 0, value: 4, next: 5 })).toBe(
      'Record : 4 / 5 pour passer Argent',
    );
    expect(last({ key: 'streak', tier: 2, value: 9, next: null })).toBe(
      'Record : 9 · niveau max atteint',
    );
    expect(last({ key: 'duo', tier: 0, value: 4, next: 5 })).toBe(
      'Meilleur duo : 4 / 5 pour passer Argent',
    );
  });

  it('says the top level is reached at gold', () => {
    const lines = trainingBadgeTooltip({ key: 'king', tier: 2, value: 5, next: null }).split('\n');

    expect(lines[0]).toBe('Roi de la soirée · Or (III)');
    expect(lines.at(-1)).toBe('Total : 5 · niveau max atteint');
  });

  it('states for every badge that it counts the whole club history', () => {
    for (const definition of Object.values(TRAINING_BADGE_DEFINITIONS)) {
      expect(definition.rule).toContain("tout l'historique du club");
    }
  });

  it('words every rule and description neutrally, as the badge also shows another member', () => {
    const secondPerson = /\b(tu|ton|ta|tes)\b/i;

    for (const definition of Object.values(TRAINING_BADGE_DEFINITIONS)) {
      expect(definition.rule).not.toMatch(secondPerson);
      expect(definition.description).not.toMatch(secondPerson);
    }
  });
});
