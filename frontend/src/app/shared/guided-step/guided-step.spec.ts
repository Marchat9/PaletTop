import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { InlineNotice } from '../inline-notice/inline-notice';
import { GuidedStep } from './guided-step';

@Component({
  imports: [GuidedStep],
  template: `
    <app-guided-step
      step="Étape 2 sur 4 — Jouer les rounds"
      title="Le round 3 est en cours"
      say="Saisissez chaque score."
      [tone]="tone()"
      [why]="why()"
      [whyTone]="whyTone()"
      [othersNote]="othersNote()"
      [hasOthers]="withOthers()"
    >
      <button main class="main-btn">Lancer</button>
      <button others class="other-btn">PDF</button>
      <span footer class="footer-slot">pied</span>
    </app-guided-step>
  `,
})
class Host {
  readonly tone = input<'current' | 'done'>('current');
  readonly why = input<string | null>(null);
  readonly whyTone = input<'info' | 'alert'>('info');
  readonly othersNote = input<string | null>(null);
  readonly withOthers = input<boolean>(true);
}

function setup(
  inputs: Partial<Record<'tone' | 'why' | 'whyTone' | 'othersNote' | 'withOthers', unknown>> = {},
) {
  const fixture = TestBed.createComponent(Host);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

describe('GuidedStep', () => {
  it('renders step, title and say with the projected main button and footer', () => {
    const text = setup().nativeElement.textContent;

    expect(text).toContain('Étape 2 sur 4 — Jouer les rounds');
    expect(text).toContain('Le round 3 est en cours');
    expect(text).toContain('Saisissez chaque score.');
    expect(text).toContain('Lancer');
    expect(text).toContain('pied');
  });

  it('renders the why notice only when given', () => {
    expect(setup().debugElement.query(By.directive(InlineNotice))).toBeNull();

    const withWhy = setup({ why: 'Il reste 3 matchs sans score.' });
    expect(withWhy.debugElement.query(By.directive(InlineNotice))).not.toBeNull();
    expect(withWhy.nativeElement.textContent).toContain('Il reste 3 matchs sans score.');
  });

  it('shows « Autres choses possibles » with the projected buttons', () => {
    const fixture = setup();

    expect(fixture.nativeElement.textContent).toContain('Autres choses possibles');
    expect(fixture.nativeElement.querySelector('.other-btn')).not.toBeNull();
  });

  it('hides « Autres choses possibles » when hasOthers is false', () => {
    const fixture = setup({ withOthers: false });

    expect(fixture.nativeElement.textContent).not.toContain('Autres choses possibles');
  });

  it('shows othersNote under the others', () => {
    const fixture = setup({ othersNote: 'Les PDF ne contiennent que les matchs déjà joués.' });

    expect(fixture.nativeElement.textContent).toContain(
      'Les PDF ne contiennent que les matchs déjà joués.',
    );
  });

  it('adds the class is-done for the done tone', () => {
    expect(
      setup({ tone: 'done' }).nativeElement.querySelector('.guided-step.is-done'),
    ).not.toBeNull();
    expect(setup().nativeElement.querySelector('.guided-step.is-done')).toBeNull();
  });
});
