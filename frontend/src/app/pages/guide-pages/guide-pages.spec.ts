import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { BretonRulesPage } from './breton-rules-page/breton-rules-page';
import { ContestGuidePage } from './contest-guide-page/contest-guide-page';
import { VendeenRulesPage } from './vendeen-rules-page/vendeen-rules-page';

describe('guide pages', () => {
  const pages: [string, Type<unknown>][] = [
    ['Règles du palet breton sur planche', BretonRulesPage],
    ['Règles du palet vendéen', VendeenRulesPage],
    ['Organiser un concours de palet', ContestGuidePage],
  ];

  it.each(pages)('%s: one top heading and its sources', (heading, page) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(page);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    const headings = Array.from(element.querySelectorAll('h1'), (h) => h.textContent?.trim());
    expect(headings).toEqual([heading]);
    expect(element.querySelector('.sources a')).not.toBeNull();
  });
});
