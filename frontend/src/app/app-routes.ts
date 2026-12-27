import { Routes } from '@angular/router';
import { HOME_TITLE } from './app-title-strategy';
import { superAdminConnectedGuard } from './guards/super-admin-connected.guard';
import { trainingAdminGuard } from './guards/training-admin.guard';
import { unsavedChangesGuard } from './guards/unsaved-configuration.guard';
import {
  ADMIN_TOURNAMENT_CONNECTION,
  ADMIN_TRAINING_CONNECTION,
  PLAYER_TOURNAMENT_CONNECTION,
  PLAYER_TRAINING_CONNECTION,
  SPECTATOR_TOURNAMENT_CONNECTION,
  SPECTATOR_TRAINING_CONNECTION,
} from './pages/connections/connection-page/connection-page.configs';
import { CONNECTION_ROUTE_DATA_KEY } from './pages/connections/connection-page/connection-page.model';

/** Entry of a universe without codes in the URL: one page, configured by the route. */
const connectionPage = () =>
  import('./pages/connections/connection-page/connection-page').then((m) => m.ConnectionPage);

const tournamentRoutes: Routes = [
  {
    path: 'admin/tournament-creation',
    loadComponent: () =>
      import('./pages/tournament-create-page/tournament-create-page').then(
        (m) => m.TournamentCreatePageComponent,
      ),
  },
  {
    path: 'admin/tournament',
    loadComponent: connectionPage,
    data: { [CONNECTION_ROUTE_DATA_KEY]: ADMIN_TOURNAMENT_CONNECTION },
  },
  {
    path: 'admin/tournament/:tournamentCode',
    loadComponent: () =>
      import('./pages/admin-tournament-page/admin-tournament-page.component').then(
        (m) => m.AdminTournamentPageComponent,
      ),
  },
  {
    path: 'admin/tournament/:tournamentCode/configuration',
    loadComponent: () =>
      import('./pages/admin-tournament-configuration-page/admin-tournament-configuration-page').then(
        (m) => m.AdminTournamentConfigurationPage,
      ),
    canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'player/tournament',
    loadComponent: connectionPage,
    data: { [CONNECTION_ROUTE_DATA_KEY]: PLAYER_TOURNAMENT_CONNECTION },
  },
  {
    path: 'player/tournament/:tournamentCode/:teamCode',
    loadComponent: () =>
      import('./pages/player-team-match-page/player-team-match-page').then(
        (m) => m.PlayerTeamMatchPageComponent,
      ),
  },
  {
    path: 'spectateur',
    loadComponent: connectionPage,
    data: { [CONNECTION_ROUTE_DATA_KEY]: SPECTATOR_TOURNAMENT_CONNECTION },
  },
  {
    path: 'spectateur/:tournamentCode',
    loadComponent: () =>
      import('./pages/spectator-page/spectator-page').then((m) => m.SpectatorPageComponent),
  },
];

const trainingRoutes: Routes = [
  {
    path: 'spectateur/training',
    loadComponent: connectionPage,
    data: { [CONNECTION_ROUTE_DATA_KEY]: SPECTATOR_TRAINING_CONNECTION },
  },
  {
    path: 'spectateur/training/:sessionCode',
    loadComponent: () =>
      import('./pages/spectator-training-page/spectator-training-page').then(
        (m) => m.SpectatorTrainingPage,
      ),
  },
  {
    path: 'admin/training-creation',
    loadComponent: () =>
      import('./pages/training-creation-page/training-creation-page').then(
        (m) => m.TrainingCreationPage,
      ),
  },
  {
    path: 'admin/training',
    loadComponent: connectionPage,
    data: { [CONNECTION_ROUTE_DATA_KEY]: ADMIN_TRAINING_CONNECTION },
  },
  {
    path: 'admin/training/:trainingCode',
    canActivate: [trainingAdminGuard],
    loadComponent: () =>
      import('./pages/admin-training-page/admin-training-page').then((m) => m.AdminTrainingPage),
  },
  {
    path: 'admin/training/:trainingCode/session-creation',
    canActivate: [trainingAdminGuard],
    loadComponent: () =>
      import('./pages/training-session-creation-page/training-session-creation-page').then(
        (m) => m.TrainingSessionCreationPage,
      ),
  },
  {
    path: 'admin/training/:trainingCode/session/:sessionCode',
    canActivate: [trainingAdminGuard],
    loadComponent: () =>
      import('./pages/admin-training-session-page/admin-training-session-page').then(
        (m) => m.AdminTrainingSessionPage,
      ),
  },
  {
    path: 'admin/training/:trainingCode/stats/:memberId',
    canActivate: [trainingAdminGuard],
    loadComponent: () =>
      import('./pages/admin-training-stats-page/admin-training-stats-page').then(
        (m) => m.AdminTrainingStatsPage,
      ),
  },
  {
    path: 'player/training',
    loadComponent: connectionPage,
    data: { [CONNECTION_ROUTE_DATA_KEY]: PLAYER_TRAINING_CONNECTION },
  },
  // A guest has no club page: the session codes lead straight to the session.
  {
    path: 'player/training/guest/:sessionCode/:participantCode',
    loadComponent: () =>
      import('./pages/player-training-session-page/player-training-session-page').then(
        (m) => m.PlayerTrainingSessionPage,
      ),
  },
  {
    path: 'player/training/:clubCode/:memberCode',
    loadComponent: () =>
      import('./pages/player-training-club-page/player-training-club-page').then(
        (m) => m.PlayerTrainingClubPage,
      ),
  },
  {
    path: 'player/training/:clubCode/:memberCode/session/:sessionCode',
    loadComponent: () =>
      import('./pages/player-training-session-page/player-training-session-page').then(
        (m) => m.PlayerTrainingSessionPage,
      ),
  },
  {
    path: 'player/training/:clubCode/:memberCode/stats',
    loadComponent: () =>
      import('./pages/player-training-stats-page/player-training-stats-page').then(
        (m) => m.PlayerTrainingStatsPage,
      ),
  },
];

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: HOME_TITLE,
    loadComponent: () => import('./pages/home-page/home-page').then((m) => m.HomePageComponent),
  },
  // The former address of the home page: kept for the bookmarks and the installed applications.
  { path: 'accueil', redirectTo: '' },

  // Training first: `spectateur/training` must not be read as `spectateur/:tournamentCode`.
  ...trainingRoutes,
  ...tournamentRoutes,

  {
    path: 'friendly-match',
    title: 'Compter les points au palet | PaletTop',
    data: {
      description:
        'Compteur de points gratuit pour le palet : nommez les équipes, choisissez le score à atteindre et suivez la partie, sans compte à créer.',
    },
    loadComponent: () =>
      import('./pages/friendly-match-page/friendly-match-page').then(
        (m) => m.FriendlyMatchPageComponent,
      ),
  },
  {
    path: 'regles-palet-breton',
    title: 'Règles du palet breton sur planche | PaletTop',
    data: {
      description:
        'Les règles du palet breton sur planche : matériel, distance de lancer, déroulement d’une mène et comptage des points.',
    },
    loadComponent: () =>
      import('./pages/guide-pages/breton-rules-page/breton-rules-page').then(
        (m) => m.BretonRulesPage,
      ),
  },
  {
    path: 'regles-palet-vendeen',
    title: 'Règles du palet vendéen sur plomb | PaletTop',
    data: {
      description:
        'Les règles du palet vendéen : plaque de plomb, palets en fonte ou en laiton, distances, équipes et points.',
    },
    loadComponent: () =>
      import('./pages/guide-pages/vendeen-rules-page/vendeen-rules-page').then(
        (m) => m.VendeenRulesPage,
      ),
  },
  {
    path: 'organiser-concours-palet',
    title: 'Organiser un concours de palet | PaletTop',
    data: {
      description:
        'Préparer un concours de palet : matériel, formules, classement des équipes et tenue des scores en ligne.',
    },
    loadComponent: () =>
      import('./pages/guide-pages/contest-guide-page/contest-guide-page').then(
        (m) => m.ContestGuidePage,
      ),
  },
  {
    path: 'super-admin/tournament/:id',
    canActivate: [superAdminConnectedGuard],
    loadComponent: () =>
      import('./pages/super-admin-tournament-page/super-admin-tournament-page').then(
        (m) => m.SuperAdminTournamentPageComponent,
      ),
  },
  {
    path: 'super-admin/training/:id',
    canActivate: [superAdminConnectedGuard],
    loadComponent: () =>
      import('./pages/super-admin-training-page/super-admin-training-page').then(
        (m) => m.SuperAdminTrainingPageComponent,
      ),
  },
  {
    path: 'super-admin',
    loadComponent: () =>
      import('./pages/super-admin-page/super-admin-page').then((m) => m.SuperAdminPageComponent),
  },
  { path: '**', redirectTo: '' },
];
