import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot } from '@angular/router';
import { vi } from 'vitest';

import { AppTitleStrategy, DEFAULT_DESCRIPTION, DEFAULT_TITLE } from './app-title-strategy';

describe('AppTitleStrategy', () => {
  it('rend le nom de l’application à une page sans titre', () => {
    const strategy = TestBed.inject(AppTitleStrategy);
    const setTitle = vi.spyOn(TestBed.inject(Title), 'setTitle');
    vi.spyOn(strategy, 'buildTitle').mockReturnValue(undefined);

    strategy.updateTitle({} as RouterStateSnapshot);

    expect(setTitle).toHaveBeenCalledWith(DEFAULT_TITLE);
  });

  it('écrit la description de la route, puis rend celle de l’application', () => {
    const strategy = TestBed.inject(AppTitleStrategy);
    const meta = TestBed.inject(Meta);
    vi.spyOn(strategy, 'buildTitle').mockReturnValue('Titre');
    const snapshot = (data: object) =>
      ({ root: { firstChild: { data } } }) as unknown as RouterStateSnapshot;

    strategy.updateTitle(snapshot({ description: 'Une page' }));
    expect(meta.getTag('name="description"')?.content).toBe('Une page');

    strategy.updateTitle(snapshot({}));
    expect(meta.getTag('name="description"')?.content).toBe(DEFAULT_DESCRIPTION);
  });
});
