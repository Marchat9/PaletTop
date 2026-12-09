import { CompetitionMode } from 'src/enum/tounament.enum';
import { SpecificTournamentConfig } from 'src/modules/tournaments/dto/tournament-comptetition-configuration.dto';
import { TournamentConfigurationDto } from 'src/modules/tournaments/dto/tournament-configuration.dto';
import { AdminTournamentDto } from 'src/modules/tournaments/responses/admin-tournament.dto';
import { GlobalRankingEntry } from 'src/modules/tournaments/responses/ranking.dto';
import { TournamentPlan } from 'src/modules/tournaments/strategies/structured/plan/plan.types';

/** Match counts over every round of a tournament. */
export interface TournamentProgressDto {
    /** Latest round still holding a non-validated match, else the last round; null without rounds. */
    currentRound: number | null;
    totalMatches: number;
    /** Played matches validated by the admin (byes excluded). */
    validatedMatches: number;
    /** Played matches not validated yet (byes excluded). */
    pendingMatches: number;
    byeMatches: number;
}

/** "Overview" tab of the super-admin tournament page. */
export interface SuperAdminTournamentOverviewDto extends AdminTournamentDto {
    activatedAt: string | null;
    completedAt: string | null;
    /** When the last match was finished; null before any score. */
    lastScoreAt: string | null;
    progress: TournamentProgressDto;
    /** The first five teams of the global ranking. */
    topRanking: GlobalRankingEntry[];
}

/** One row of the "Teams" tab: the team with its stats from the global ranking. */
export interface SuperAdminTournamentTeamRowDto {
    id: string;
    number: number;
    name: string | null;
    code: string;
    players: string[];
    clubs: string[];
    played: number;
    wins: number;
    losses: number;
    pointsFor: number;
    pointsAgainst: number;
    /** French label of the section of the final standings, null when there is none. */
    section: string | null;
}

/** "Ranking" tab. */
export interface SuperAdminTournamentRankingDto {
    ranking: GlobalRankingEntry[];
    plan: TournamentPlan | null;
}

/** "Configuration" tab. */
export interface SuperAdminTournamentConfigurationDto {
    competitionMode: CompetitionMode;
    configuration: TournamentConfigurationDto;
    competitionConfiguration: SpecificTournamentConfig;
    plan: TournamentPlan | null;
    createdAt: string;
    activatedAt: string | null;
    completedAt: string | null;
}
