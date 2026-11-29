import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TrainingBadgeDto } from 'src/app/store/training/training.models';
import { TrainingBadge, trainingBadgeTitle } from './training-badge';

function setup(badge: TrainingBadgeDto, variant: 'mini' | 'full' = 'full') {
  const fixture = TestBed.createComponent(TrainingBadge);
  fixture.componentRef.setInput('badge', badge);
  fixture.componentRef.setInput('variant', variant);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('TrainingBadge', () => {
  it('shows the name, the description, the level and the progress to the next tier', () => {
    const element = setup({ key: 'duo', tier: 1, value: 5, next: 10 });

    expect(element.querySelector('.badge')?.classList).toContain('silver');
    expect(element.querySelector('.name')?.textContent?.trim()).toBe('Duo de choc');
    expect(element.querySelector('.description')?.textContent?.trim()).toBe(
      'Victoires avec le même partenaire',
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
