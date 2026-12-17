import { TestBed } from '@angular/core/testing';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { TournamentNextStep } from './tournament-next-step';

function tournament(teamCount: number, overrides: Partial<TournamentDto> = {}): TournamentDto {
  return {
    status: TournamentStatus.DRAFT,
    configuration: { maxTeamCapacity: 16, competitionMode: 'standard' },
    teams: Array.from({ length: teamCount }, (_, i) => ({
      id: `t${i}`,
      name: `T${i}`,
      players: [],
    })),
    ...overrides,
  } as unknown as TournamentDto;
}

const active = (overrides: Partial<TournamentDto> = {}) =>
  tournament(8, { status: TournamentStatus.ACTIVE, ...overrides });
const finished = () => tournament(8, { status: TournamentStatus.FINISHED });

type Inputs = Partial<Record<string, unknown>>;

function setup(value: TournamentDto, inputs: Inputs = {}) {
  const fixture = TestBed.createComponent(TournamentNextStep);
  fixture.componentRef.setInput('tournament', value);
  for (const [key, input] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, input);
  }
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, host };
}

const buttons = (host: HTMLElement) =>
  Array.from(host.querySelectorAll<HTMLElement>('app-button')).map((button) => ({
    label: button.textContent?.trim() ?? '',
    disabled: button.querySelector('.button')?.getAttribute('aria-disabled') === 'true',
    element: button,
  }));
const find = (host: HTMLElement, label: string) =>
  buttons(host).find((button) => button.label.includes(label));
const has = (host: HTMLElement, label: string) => !!find(host, label);
const click = (host: HTMLElement, label: string) =>
  find(host, label)?.element.querySelector<HTMLElement>('.button, button')?.click();

describe('TournamentNextStep', () => {
  describe('cancelling the latest round', () => {
    it('offers it, red, next to the other actions while the rounds are played', () => {
      const { host } = setup(active(), { canCancelRound: true, nextRoundNumber: 3 });

      const button = find(host, 'Annuler le round 2');
      expect(button).toBeDefined();
      expect(button?.element.querySelector('.button')?.classList.contains('error')).toBe(true);
    });

    it('offers it once the last round is done as well', () => {
      const { host } = setup(active(), {
        canCancelRound: true,
        canFinish: true,
        nextRoundNumber: 4,
      });

      expect(has(host, 'Annuler le round 3')).toBe(true);
    });

    it('hides it when there is no round to go back to', () => {
      const { host } = setup(active(), { canCancelRound: false, nextRoundNumber: 2 });

      expect(host.textContent).not.toContain('Annuler le round');
    });

    it('asks the page to cancel when pressed', () => {
      const { fixture, host } = setup(active(), { canCancelRound: true, nextRoundNumber: 3 });
      const emitted = vi.fn();
      fixture.componentInstance.cancelRound.subscribe(emitted);

      click(host, 'Annuler le round 2');

      expect(emitted).toHaveBeenCalledTimes(1);
    });
  });

  describe('prepare (draft)', () => {
    it('asks to add teams, with the other possible actions underneath', () => {
      const { host } = setup(tournament(1));

      expect(host.textContent).toContain('Étape 1 sur 4 — Préparer');
      expect(host.textContent).toContain('Ajoutez les équipes qui participent');
      expect(host.textContent).toContain('Il en faut au moins 2 pour démarrer.');
      expect(has(host, 'Ajouter une équipe')).toBe(true);
      expect(has(host, "Envoyer un fichier d'équipes")).toBe(true);
      expect(has(host, 'Modifier les réglages du tournoi')).toBe(true);
    });

    it('makes « Ajouter une équipe » and « Envoyer un fichier » both main buttons below two teams', () => {
      const { host } = setup(tournament(1));
      const variant = (label: string) =>
        find(host, label)?.element.querySelector('.button')?.classList.contains('primary');

      expect(variant('Ajouter une équipe')).toBe(true);
      expect(variant("Envoyer un fichier d'équipes")).toBe(true);
    });

    it('turns them into secondary buttons once the start is possible', () => {
      const { host } = setup(tournament(3));
      const variant = (label: string) =>
        find(host, label)?.element.querySelector('.button')?.classList.contains('secondary');

      expect(variant('Ajouter une équipe')).toBe(true);
      expect(variant("Envoyer un fichier d'équipes")).toBe(true);
    });

    it('greys the start with the reason while teams are missing', () => {
      const { host } = setup(tournament(1));

      expect(find(host, 'Démarrer le tournoi')?.disabled).toBe(true);
      expect(host.textContent).toContain("Pour l'instant, 1 équipe est inscrite");
      expect(host.textContent).toContain('Il en manque au moins 1');
    });

    it('makes the start the main action once two teams are registered', () => {
      const { host } = setup(tournament(3));

      expect(find(host, 'Démarrer le tournoi')?.disabled).toBe(false);
      expect(has(host, 'Ajouter une équipe')).toBe(true);
    });

    it('explains a championship that cannot start yet and keeps the start disabled', () => {
      const { host } = setup(
        tournament(3, {
          configuration: {
            maxTeamCapacity: 8,
            competitionMode: 'championship',
            competitionConfiguration: { homeClub: 'Home', awayClub: 'Away' },
          },
        } as unknown as Partial<TournamentDto>),
      );

      expect(host.textContent).toContain('4 équipes contre 4');
      expect(find(host, 'Démarrer le tournoi')?.disabled).toBe(true);
    });

    it('hides the import for a championship and when the tournament is full', () => {
      const championship = {
        configuration: {
          maxTeamCapacity: 16,
          competitionMode: 'championship',
          competitionConfiguration: { homeClub: 'Home', awayClub: 'Away' },
        },
      } as unknown as Partial<TournamentDto>;
      const upDownFull = {
        configuration: { maxTeamCapacity: 16, competitionMode: 'up_down' },
      } as unknown as Partial<TournamentDto>;

      expect(has(setup(tournament(0, championship)).host, "Envoyer un fichier d'équipes")).toBe(
        false,
      );
      expect(has(setup(tournament(16, upDownFull)).host, "Envoyer un fichier d'équipes")).toBe(
        false,
      );
    });

    it('emits addTeam, importTeams, startTournament and openSettings', () => {
      const { fixture, host } = setup(tournament(3));
      const spies = {
        addTeam: vi.fn(),
        importTeams: vi.fn(),
        startTournament: vi.fn(),
        openSettings: vi.fn(),
      };
      fixture.componentInstance.addTeam.subscribe(spies.addTeam);
      fixture.componentInstance.importTeams.subscribe(spies.importTeams);
      fixture.componentInstance.startTournament.subscribe(spies.startTournament);
      fixture.componentInstance.openSettings.subscribe(spies.openSettings);

      click(host, 'Ajouter une équipe');
      click(host, "Envoyer un fichier d'équipes");
      click(host, 'Démarrer le tournoi');
      click(host, 'Modifier les réglages du tournoi');

      for (const spy of Object.values(spies)) {
        expect(spy).toHaveBeenCalledTimes(1);
      }
    });
  });

  describe('play (active)', () => {
    const play = (inputs: Inputs = {}) =>
      setup(active(), { nextRoundNumber: 4, canGenerateNext: false, ...inputs });

    it('greys « Lancer le round 4 » and says how many scores are missing', () => {
      const { host } = play({ unscoredCount: 3 });

      expect(host.textContent).toContain('Étape 2 sur 4 — Jouer les rounds');
      expect(host.textContent).toContain('Le round 3 est en cours');
      expect(find(host, 'Lancer le round 4')?.disabled).toBe(true);
      expect(host.textContent).toContain('Il reste 3 matchs à saisir ou à valider');
    });

    it('uses the singular for one missing score', () => {
      expect(play({ unscoredCount: 1 }).host.textContent).toContain(
        'Il reste 1 match à saisir ou à valider',
      );
    });

    it('enables the next round once everything is entered', () => {
      const { host } = play({ unscoredCount: 0, canGenerateNext: true });

      expect(host.textContent).toContain('Tous les scores du round 3 sont saisis');
      expect(find(host, 'Lancer le round 4')?.disabled).toBe(false);
    });

    // Review focus: a round with only byes has no match to score.
    it('does not block the next round when the round has no match to score', () => {
      const { host } = play({ unscoredCount: 0, canGenerateNext: true });

      expect(host.textContent).not.toContain('Il reste');
      expect(find(host, 'Lancer le round 4')?.disabled).toBe(false);
    });

    it('offers the settings read-only, the two PDF and the note about played matches', () => {
      const { host } = play({ unscoredCount: 2, settingsReadOnly: true });

      expect(has(host, 'Consulter les réglages')).toBe(true);
      expect(has(host, 'Télécharger le classement (PDF)')).toBe(true);
      expect(has(host, 'Télécharger les matchs (PDF)')).toBe(true);
      expect(host.textContent).toContain('Les PDF ne contiennent que les matchs déjà joués.');
    });

    it('emits nextRound, downloadRanking and downloadMatches', () => {
      const { fixture, host } = play({ unscoredCount: 0, canGenerateNext: true });
      const nextRound = vi.fn();
      const downloadRanking = vi.fn();
      const downloadMatches = vi.fn();
      fixture.componentInstance.nextRound.subscribe(nextRound);
      fixture.componentInstance.downloadRanking.subscribe(downloadRanking);
      fixture.componentInstance.downloadMatches.subscribe(downloadMatches);

      click(host, 'Lancer le round 4');
      click(host, 'Télécharger le classement (PDF)');
      click(host, 'Télécharger les matchs (PDF)');

      expect(nextRound).toHaveBeenCalledTimes(1);
      expect(downloadRanking).toHaveBeenCalledTimes(1);
      expect(downloadMatches).toHaveBeenCalledTimes(1);
    });
  });

  describe('play in an up-down without round limit', () => {
    const upDown = (competitionConfiguration: object) =>
      active({
        configuration: {
          maxTeamCapacity: 16,
          competitionMode: 'up_down',
          competitionConfiguration,
        },
      } as unknown as Partial<TournamentDto>);
    const unlimited = () => upDown({});

    it('keeps « Lancer le round N+1 » as the main action and offers « Terminer le tournoi » too', () => {
      const { fixture, host } = setup(unlimited(), {
        nextRoundNumber: 2,
        canGenerateNext: true,
        canFinish: true,
        unscoredCount: 0,
      });
      const finish = vi.fn();
      fixture.componentInstance.finishTournament.subscribe(finish);

      expect(find(host, 'Lancer le round 2')?.disabled).toBe(false);
      expect(find(host, 'Terminer le tournoi')?.disabled).toBe(false);
      click(host, 'Terminer le tournoi');
      expect(finish).toHaveBeenCalledTimes(1);
    });

    it('greys both buttons while a score is missing', () => {
      const { host } = setup(unlimited(), {
        nextRoundNumber: 2,
        canGenerateNext: false,
        canFinish: false,
        unscoredCount: 2,
      });

      expect(find(host, 'Lancer le round 2')?.disabled).toBe(true);
      expect(find(host, 'Terminer le tournoi')?.disabled).toBe(true);
      expect(host.textContent).toContain('ou terminer le tournoi');
    });

    it('does not offer « Terminer le tournoi » with a fixed number of rounds', () => {
      const { host } = setup(upDown({ numberOfRound: 3 }), {
        nextRoundNumber: 2,
        canGenerateNext: true,
        canFinish: false,
      });

      expect(has(host, 'Terminer le tournoi')).toBe(false);
    });

    it('offers no next round while the last of the fixed rounds is played', () => {
      const { host } = setup(upDown({ numberOfRound: 3 }), {
        nextRoundNumber: 4,
        canGenerateNext: false,
        canFinish: false,
        unscoredCount: 2,
      });

      expect(has(host, 'Lancer le round')).toBe(false);
      expect(find(host, 'Terminer le tournoi')?.disabled).toBe(true);
      expect(host.textContent).toContain('vous pourrez terminer le tournoi');
      expect(host.textContent).not.toContain('ce bouton devient doré');
    });

    it('still offers the next round before the last of the fixed rounds', () => {
      const { host } = setup(upDown({ numberOfRound: 3 }), {
        nextRoundNumber: 3,
        canGenerateNext: false,
        unscoredCount: 2,
      });

      expect(find(host, 'Lancer le round 3')?.disabled).toBe(true);
      expect(has(host, 'Terminer le tournoi')).toBe(false);
    });
  });

  describe('play in a structured tournament', () => {
    const plan = {
      totalRounds: 5,
      rounds: [
        { number: 1, kind: 'qualifying', label: 'Phase qualificative 1/2' },
        { number: 2, kind: 'qualifying', label: 'Phase qualificative 2/2' },
        { number: 3, kind: 'elimination', label: 'Quarts de finale' },
        { number: 4, kind: 'elimination', label: 'Demi-finales' },
        { number: 5, kind: 'elimination', label: 'Finale' },
      ],
    };
    const structured = () =>
      active({
        configuration: { maxTeamCapacity: 16, competitionMode: 'standard' },
        plan,
      } as unknown as Partial<TournamentDto>);

    it.each([
      [2, 'Lancer la qualification 2'],
      [3, 'Lancer les quarts de finale'],
      [4, 'Lancer les demi-finales'],
      [5, 'Lancer la finale'],
    ])('names the button of the round %i after its phase', (nextRoundNumber, label) => {
      const { host } = setup(structured(), { nextRoundNumber, canGenerateNext: true });

      expect(has(host, label)).toBe(true);
    });

    it('names the button of a numbered elimination round after it', () => {
      const withElimination = active({
        configuration: { maxTeamCapacity: 16, competitionMode: 'standard' },
        plan: {
          totalRounds: 3,
          rounds: [
            { number: 1, kind: 'qualifying', label: 'Phase qualificative 1/1' },
            { number: 2, kind: 'elimination', label: 'Élimination 1' },
            { number: 3, kind: 'elimination', label: 'Finale' },
          ],
        },
      } as unknown as Partial<TournamentDto>);
      const { host } = setup(withElimination, { nextRoundNumber: 2, canGenerateNext: true });

      expect(has(host, 'Lancer les éliminations 1')).toBe(true);
    });

    it('offers no next round while the final is played, only « Terminer le tournoi »', () => {
      const { host } = setup(structured(), {
        nextRoundNumber: 6,
        canGenerateNext: false,
        canFinish: false,
        unscoredCount: 1,
      });

      expect(has(host, 'Lancer')).toBe(false);
      expect(find(host, 'Terminer le tournoi')?.disabled).toBe(true);
    });
  });

  describe('label of the next round, in every mode', () => {
    const plan = (...labels: string[]) => ({
      totalRounds: labels.length,
      rounds: labels.map((label, index) => ({
        number: index + 1,
        kind: label.startsWith('Phase') ? 'qualifying' : 'elimination',
        label,
      })),
    });
    const inMode = (competitionMode: string, tournamentPlan?: object | null) =>
      active({
        // An up-down always carries its configuration (no round limit here).
        configuration: { maxTeamCapacity: 16, competitionMode, competitionConfiguration: {} },
        plan: tournamentPlan,
      } as unknown as Partial<TournamentDto>);
    const launchButton = (host: HTMLElement) =>
      // The text of an app-button starts with its icon name: keep from « Lancer ».
      buttons(host)
        .map((button) => button.label.match(/Lancer.*/)?.[0])
        .find(Boolean);

    describe.each(['standard', 'up_down', 'championship'])('%s', (mode) => {
      it('says « Lancer le round suivant » when the next round is unknown', () => {
        const { host } = setup(inMode(mode), { canGenerateNext: true });

        expect(launchButton(host)).toBe('Lancer le round suivant');
      });

      it('says « Lancer le round N » without a plan', () => {
        const { host } = setup(inMode(mode), { nextRoundNumber: 3, canGenerateNext: true });

        expect(launchButton(host)).toBe('Lancer le round 3');
      });
    });

    it.each(['up_down', 'championship'])(
      'ignores a plan in %s: only a structured tournament names its phases',
      (mode) => {
        const { host } = setup(inMode(mode, plan('Phase qualificative 1/1', 'Finale', 'Finale')), {
          nextRoundNumber: 2,
          canGenerateNext: true,
        });

        expect(launchButton(host)).toBe('Lancer le round 2');
      },
    );

    describe('structured (standard with a plan)', () => {
      const full = plan(
        'Phase qualificative 1/3',
        'Phase qualificative 2/3',
        'Phase qualificative 3/3',
        'Élimination 1',
        'Élimination 2',
        'Quarts de finale',
        'Demi-finales',
        'Finale',
      );

      it.each([
        [1, 'Lancer la qualification 1'],
        [2, 'Lancer la qualification 2'],
        [3, 'Lancer la qualification 3'],
        [4, 'Lancer les éliminations 1'],
        [5, 'Lancer les éliminations 2'],
        [6, 'Lancer les quarts de finale'],
        [7, 'Lancer les demi-finales'],
        [8, 'Lancer la finale'],
      ])('round %i is « %s »', (nextRoundNumber, label) => {
        const { host } = setup(inMode('standard', full), {
          nextRoundNumber,
          canGenerateNext: true,
        });

        expect(launchButton(host)).toBe(label);
      });

      it('keeps the two digits of a long list of rounds', () => {
        const long = plan(
          ...Array.from({ length: 12 }, (_, index) => `Phase qualificative ${index + 1}/12`),
          'Finale',
        );
        const { host } = setup(inMode('standard', long), {
          nextRoundNumber: 11,
          canGenerateNext: true,
        });

        expect(launchButton(host)).toBe('Lancer la qualification 11');
      });

      it('falls back to « Lancer le round N » for a round the plan does not name as a phase', () => {
        const { host } = setup(inMode('standard', plan('Phase qualificative 1/1', 'Consolante')), {
          nextRoundNumber: 2,
          canGenerateNext: true,
        });

        expect(launchButton(host)).toBe('Lancer le round 2');
      });

      it('falls back to « Lancer le round N » while the plan is not known', () => {
        const { host } = setup(inMode('standard', null), {
          nextRoundNumber: 2,
          canGenerateNext: true,
        });

        expect(launchButton(host)).toBe('Lancer le round 2');
      });

      it('names the round on the final of a plan with a third place match too', () => {
        const withThirdPlace = {
          ...plan('Phase qualificative 1/1', 'Finale'),
          rounds: [
            { number: 1, kind: 'qualifying', label: 'Phase qualificative 1/1' },
            {
              number: 2,
              kind: 'elimination',
              label: 'Finale',
              groups: [{ kind: 'main' }, { kind: 'third_place' }],
            },
          ],
        };
        const { host } = setup(inMode('standard', withThirdPlace), {
          nextRoundNumber: 2,
          canGenerateNext: true,
        });

        expect(launchButton(host)).toBe('Lancer la finale');
      });

      it('greys the named button while a score is missing, and tells why', () => {
        const { host } = setup(inMode('standard', full), {
          nextRoundNumber: 7,
          canGenerateNext: false,
          unscoredCount: 2,
        });

        expect(find(host, 'Lancer les demi-finales')?.disabled).toBe(true);
        expect(host.textContent).toContain('ce bouton devient doré');
        expect(has(host, 'Terminer le tournoi')).toBe(false);
      });

      it('enables the named button once every score is in', () => {
        const { host } = setup(inMode('standard', full), {
          nextRoundNumber: 7,
          canGenerateNext: true,
          unscoredCount: 0,
        });

        expect(find(host, 'Lancer les demi-finales')?.disabled).toBe(false);
        expect(has(host, 'Terminer le tournoi')).toBe(false);
      });

      it('asks for the next round when the named button is pressed', () => {
        const { fixture, host } = setup(inMode('standard', full), {
          nextRoundNumber: 8,
          canGenerateNext: true,
        });
        const nextRound = vi.fn();
        fixture.componentInstance.nextRound.subscribe(nextRound);

        click(host, 'Lancer la finale');

        expect(nextRound).toHaveBeenCalledTimes(1);
      });

      it('plays the final with « Terminer le tournoi » only, greyed until the scores are in', () => {
        const { host } = setup(inMode('standard', full), {
          nextRoundNumber: 9,
          canGenerateNext: false,
          canFinish: false,
          unscoredCount: 3,
        });

        expect(launchButton(host)).toBeUndefined();
        expect(find(host, 'Terminer le tournoi')?.disabled).toBe(true);
        expect(host.textContent).toContain('vous pourrez terminer le tournoi');
        expect(host.textContent).not.toContain('ce bouton devient doré');
      });

      it('moves to the finish step once the final is scored', () => {
        const { fixture, host } = setup(inMode('standard', full), {
          nextRoundNumber: 9,
          canGenerateNext: false,
          canFinish: true,
        });
        const finish = vi.fn();
        fixture.componentInstance.finishTournament.subscribe(finish);

        expect(host.textContent).toContain('Le dernier round est terminé');
        expect(launchButton(host)).toBeUndefined();
        click(host, 'Terminer le tournoi');
        expect(finish).toHaveBeenCalledTimes(1);
      });

      it('does not offer « Terminer le tournoi » before the final', () => {
        const { host } = setup(inMode('standard', full), {
          nextRoundNumber: 8,
          canGenerateNext: false,
          unscoredCount: 2,
        });

        expect(has(host, 'Terminer le tournoi')).toBe(false);
        expect(find(host, 'Lancer la finale')?.disabled).toBe(true);
      });

      it('shows no launch button in the draft, whatever the plan', () => {
        const { host } = setup(
          tournament(8, {
            configuration: { maxTeamCapacity: 16, competitionMode: 'standard' },
            plan: full,
          } as unknown as Partial<TournamentDto>),
          { nextRoundNumber: 1 },
        );

        expect(launchButton(host)).toBeUndefined();
        expect(host.textContent).toContain('Étape 1 sur 4 — Préparer');
      });
    });
  });

  describe('finish (last round done)', () => {
    it('offers « Terminer le tournoi » as the main action and no next round', () => {
      const { fixture, host } = setup(active(), {
        canFinish: true,
        canGenerateNext: false,
        settingsReadOnly: true,
      });
      const finish = vi.fn();
      fixture.componentInstance.finishTournament.subscribe(finish);

      expect(host.textContent).toContain('Étape 3 sur 4 — Terminer');
      expect(host.textContent).toContain('Le dernier round est terminé');
      expect(has(host, 'Lancer le round')).toBe(false);
      expect(has(host, 'Télécharger le classement final (PDF)')).toBe(true);
      click(host, 'Terminer le tournoi');
      expect(finish).toHaveBeenCalledTimes(1);
    });
  });

  describe('done (finished)', () => {
    it('offers the final ranking PDF with a podium, and nothing that edits the tournament', () => {
      const podium = [
        {
          key: 'p1',
          place: 1,
          rankLabel: '1er',
          teams: [{ name: "Palet d'Or" }],
          hiddenCount: 0,
          summary: '5 victoires',
          isHighlighted: false,
        },
      ];
      const { fixture, host } = setup(finished(), {
        winnersPodium: podium,
        settingsReadOnly: true,
      });
      const downloadRanking = vi.fn();
      const backHome = vi.fn();
      fixture.componentInstance.downloadRanking.subscribe(downloadRanking);
      fixture.componentInstance.backHome.subscribe(backHome);

      expect(host.textContent).toContain('Étape 4 sur 4 — Terminé');
      expect(host.textContent).toContain('Le tournoi est terminé');
      expect(host.querySelector('app-leaderboard-podium')).not.toBeNull();
      expect(host.textContent).toContain('Plus aucun score ni réglage ne peut être modifié.');
      for (const forbidden of [
        'Ajouter une équipe',
        'Lancer le round',
        'Terminer le tournoi',
        'Modifier les réglages',
        'Démarrer le tournoi',
      ]) {
        expect(has(host, forbidden)).toBe(false);
      }
      click(host, 'Télécharger le classement final (PDF)');
      click(host, "Revenir à l'accueil");
      expect(downloadRanking).toHaveBeenCalledTimes(1);
      expect(backHome).toHaveBeenCalledTimes(1);
    });
  });

  it('shows nothing for a cancelled tournament', () => {
    const { host } = setup(tournament(4, { status: TournamentStatus.CANCELLED }));

    expect(host.querySelector('app-guided-step')).toBeNull();
  });
});
