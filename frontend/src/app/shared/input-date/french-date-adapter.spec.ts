import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { describe, expect, it } from 'vitest';
import { FrenchDateAdapter } from './french-date-adapter';

describe('FrenchDateAdapter', () => {
  it('gives the whole name of the months, whatever the style asked', () => {
    TestBed.configureTestingModule({
      providers: [FrenchDateAdapter, { provide: MAT_DATE_LOCALE, useValue: 'fr-FR' }],
    });
    const adapter = TestBed.inject(FrenchDateAdapter);

    expect(adapter.getMonthNames('short')[11]).toBe('décembre');
    expect(adapter.getMonthNames('long')[11]).toBe('décembre');
  });
});
