import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Actions, ofType } from '@ngrx/effects';
import { resyncRequested, wsSessionCancelled } from 'src/app/store/realtime/realtime.actions';

/**
 * Runs `callback` whenever a resync is requested (websocket reconnect, or the app/tab
 * coming back to the foreground). Must be called from an injection context (e.g. a
 * component constructor); the subscription is torn down automatically on destroy.
 */
export function onResyncRequested(callback: () => void): void {
  const actions$ = inject(Actions);
  const destroyRef = inject(DestroyRef);

  actions$.pipe(ofType(resyncRequested), takeUntilDestroyed(destroyRef)).subscribe(callback);
}

/**
 * Runs `callback` when the admin cancels the latest round: what a page loaded from the round it
 * shows (the current match of a team) is no longer there. Same rules as `onResyncRequested`.
 */
export function onSessionCancelled(callback: () => void): void {
  const actions$ = inject(Actions);
  const destroyRef = inject(DestroyRef);

  actions$.pipe(ofType(wsSessionCancelled), takeUntilDestroyed(destroyRef)).subscribe(callback);
}
