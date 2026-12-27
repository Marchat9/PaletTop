import { describe, expect, it } from 'vitest';
import { routes } from './app-routes';

describe('routes', () => {
  // The router keeps the first match: `spectateur/:tournamentCode` would read "training" as a
  // tournament code if it came first.
  it('declares the training spectator routes before the tournament one', () => {
    const indexOf = (path: string) => routes.findIndex((route) => route.path === path);

    expect(indexOf('spectateur/training')).toBeGreaterThanOrEqual(0);
    expect(indexOf('spectateur/training')).toBeLessThan(indexOf('spectateur/:tournamentCode'));
  });

  it('serves the home page at the root and redirects its former address', () => {
    const route = (path: string) => routes.find((candidate) => candidate.path === path);

    expect(route('')?.loadComponent).toBeDefined();
    expect(route('accueil')?.redirectTo).toBe('');
    expect(route('**')?.redirectTo).toBe('');
  });

  describe('player training', () => {
    /** Paths of the routes a URL matches, a `:param` taking any segment (the `**` fallback left out). */
    const matchingPaths = (url: string) => {
      const segments = url.split('/').filter(Boolean);
      return routes
        .map((route) => route.path ?? '')
        .filter((path) => {
          const parts = path.split('/').filter(Boolean);
          return (
            path !== '**' &&
            parts.length === segments.length &&
            parts.every((part, index) => part.startsWith(':') || part === segments[index])
          );
        });
    };

    it('no longer declares the session code routes', () => {
      const paths = routes.map((route) => route.path);

      expect(paths).not.toContain('player/training/:sessionCode/:participantCode');
      expect(paths).not.toContain('player/training/:sessionCode/:participantCode/stats');
    });

    it('reaches the session and the statistics from the club and member codes', () => {
      expect(matchingPaths('/player/training/PALET-LYON/6195/session/123456')).toEqual([
        'player/training/:clubCode/:memberCode/session/:sessionCode',
      ]);
      expect(matchingPaths('/player/training/PALET-LYON/6195/stats')).toEqual([
        'player/training/:clubCode/:memberCode/stats',
      ]);
      expect(matchingPaths('/player/training/PALET-LYON/6195')).toEqual([
        'player/training/:clubCode/:memberCode',
      ]);
    });
  });
});
