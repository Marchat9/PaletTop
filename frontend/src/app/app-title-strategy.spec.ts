import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot } from '@angular/router';
import { vi } from 'vitest';

import { AppTitleStrategy, DEFAULT_TITLE } from './app-title-strategy';

describe('AppTitleStrategy', () => {
  it('rend le nom de l’application à une page sans titre', () => {
    const strategy = TestBed.inject(AppTitleStrategy);
    const setTitle = vi.spyOn(TestBed.inject(Title), 'setTitle');
    vi.spyOn(strategy, 'buildTitle').mockReturnValue(undefined);

    strategy.updateTitle({} as RouterStateSnapshot);

    expect(setTitle).toHaveBeenCalledWith(DEFAULT_TITLE);
  });
});
