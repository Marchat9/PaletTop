import { DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { connectTournamentAdministrator } from 'src/app/store/tournament/tournament.admin.actions';
import {
  selectCurrentTournamentAdminInformations,
  selectCurrentTournamentData,
  selectCurrentTournamentError,
  selectCurrentTournamentIsLoading,
} from 'src/app/store/tournament/tournament.selectors';
import { AdminTournamentConnectionPopupComponent } from './admin-tournament-connection-popup';

function setup() {
  TestBed.configureTestingModule({
    imports: [AdminTournamentConnectionPopupComponent],
    providers: [
      { provide: DialogRef, useValue: { close: vi.fn() } },
      provideMockStore({
        selectors: [
          { selector: selectCurrentTournamentData, value: null },
          { selector: selectCurrentTournamentError, value: null },
          { selector: selectCurrentTournamentIsLoading, value: false },
          { selector: selectCurrentTournamentAdminInformations, value: null },
        ],
      }),
    ],
  });
  const store = TestBed.inject(MockStore);
  vi.spyOn(store, 'dispatch');
  const fixture = TestBed.createComponent(AdminTournamentConnectionPopupComponent);
  fixture.detectChanges();
  return { fixture, store, host: fixture.nativeElement as HTMLElement };
}

function type(host: HTMLElement, id: string, value: string): HTMLInputElement {
  const input = host.querySelector<HTMLInputElement>(`#${id} input, input#${id}`)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
}

describe('AdminTournamentConnectionPopupComponent', () => {
  it('connects when Enter is pressed in the password field', () => {
    const { fixture, store, host } = setup();
    type(host, 'tournament-code', 'LAITON');
    const password = type(host, 'tournament-password', 'secret');
    fixture.detectChanges();

    password.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(store.dispatch).toHaveBeenCalledWith(
      connectTournamentAdministrator({ code: 'LAITON', password: 'secret' }),
    );
  });

  it('does not connect on Enter while a field is empty', () => {
    const { fixture, store, host } = setup();
    const code = type(host, 'tournament-code', 'LAITON');
    fixture.detectChanges();
    (store.dispatch as unknown as { mockClear: () => void }).mockClear();

    code.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(store.dispatch).not.toHaveBeenCalled();
  });
});
