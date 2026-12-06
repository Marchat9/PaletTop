import { TestBed } from '@angular/core/testing';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { TournamentHeaderComponent } from './tournament-header.component';

function render(status = TournamentStatus.ACTIVE) {
  const fixture = TestBed.createComponent(TournamentHeaderComponent);
  fixture.componentRef.setInput('tournament', {
    name: 'Open',
    code: 'PAL-1',
    status,
    teams: [],
    configuration: { competitionMode: 'standard', competitionConfiguration: {} },
    tournamentStatus: { canFinishTournament: true },
  } as unknown as TournamentDto);
  fixture.detectChanges();
  return fixture;
}

const labels = (host: HTMLElement) =>
  Array.from(host.querySelectorAll('app-button')).map((button) => button.textContent?.trim());

describe('TournamentHeaderComponent', () => {
  it('writes « Se déconnecter » as a text button, with no ⋮ menu', () => {
    const host = render().nativeElement as HTMLElement;

    expect(labels(host).some((label) => label?.includes('Se déconnecter'))).toBe(true);
    expect(host.querySelector('app-button-icon')).toBeNull();
    expect(host.textContent).not.toContain('Actions du tournoi');
  });

  it('no longer offers « Terminer le tournoi » (the guided card does)', () => {
    const host = render().nativeElement as HTMLElement;

    expect(host.textContent).not.toContain('Terminer le tournoi');
  });

  it('no longer offers « Configuration » (the guided card does, once)', () => {
    const host = render().nativeElement as HTMLElement;

    expect(labels(host).some((label) => label?.includes('Configuration'))).toBe(false);
  });

  it('draws « Se déconnecter » in red', () => {
    const host = render().nativeElement as HTMLElement;
    const button = Array.from<HTMLElement>(host.querySelectorAll('app-button')).find((candidate) =>
      candidate.textContent?.includes('Se déconnecter'),
    );

    expect(button?.querySelector('.button')?.classList.contains('error')).toBe(true);
  });

  it('emits disconnect', () => {
    const fixture = render();
    const spy = vi.fn();
    fixture.componentInstance.disconnect.subscribe(spy);
    const button = Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll('app-button'),
    ).find((candidate) => candidate.textContent?.includes('Se déconnecter'));

    button?.querySelector<HTMLElement>('.button')?.click();

    expect(spy).toHaveBeenCalledTimes(1);
  });
});
