import { environmentAbout } from 'src/environments/splits/environment.about';
import { APP_VERSION } from 'src/environments/splits/environment.version';

export const environment = {
  appName: 'Palet Top',
  version: APP_VERSION,
  limitMobileSizePx: 768,
  backBaseApiUrl: 'http://localhost:3000',
  githubRepoUrl: 'https://github.com/Marchat9/PaletTop',

  about: environmentAbout,

  apiConfiguration: {
    delayToUpdateScore: 500, // ms
    mobileResyncDebounce: 1_000, //ms
    // A reload that unlocks the score entry is given up after this delay, then tried once more.
    reloadTimeout: 15_000, // ms
  },

  superAdmin: {
    /** Rows per page of the clubs, tournaments and trainings tables. */
    pageSize: 10,
  },

  pwa: {
    enabled: false,
    delayRepromptInDay: 14,
  },

  burgerMenu: {
    disabledKeys: [''],
    hiddenKeys: [''],
  },

  tournamentConfiguration: {
    admin: {
      hiddenFields: ['adminPassword'],
      readonlyFields: [],
    },
    maxTeamCapacity: {
      min: 2,
      max: 256,
      defaultStructured: 96,
      maxChampionship: 8,
    },
    teamImport: {
      fileName: 'PaletTop-modele-equipes',
      maxPlayersPerTeam: 12,
      maxTeamsPerImport: 256,
    },
    pointsPerGame: {
      min: 10,
      max: 15,
    },
    /** Points of the bracket finals of a structured tournament. */
    finalPointsPerGame: {
      min: 11,
      max: 15,
      default: 15,
    },
    numberOfQualifyingRounds: {
      min: 1,
      max: 10,
      default: 4,
    },
  },
};
