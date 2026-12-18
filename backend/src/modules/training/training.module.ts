import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Training } from '../../entities/training.entity';
import { TrainingMember } from '../../entities/training-member.entity';
import { TrainingSession } from '../../entities/training-session.entity';
import { TrainingParticipant } from '../../entities/training-participant.entity';
import { TrainingTeam } from '../../entities/training-team.entity';
import { TrainingTeamMember } from '../../entities/training-team-member.entity';
import { TrainingRound } from '../../entities/training-round.entity';
import { TrainingMatch } from '../../entities/training-match.entity';
import { TrainingManualSeason } from '../../entities/training-manual-season.entity';
import { TrainingClubViewController } from './controllers/training-club-view.controller';
import { TrainingController } from './controllers/training.controller';
import { TrainingParticipantController } from './controllers/training-participant.controller';
import { TrainingRoundController } from './controllers/training-round.controller';
import { TrainingScoreController } from './controllers/training-score.controller';
import { TrainingSessionController } from './controllers/training-session.controller';
import { TrainingStatsController } from './controllers/training-stats.controller';
import { TrainingTeamController } from './controllers/training-team.controller';
import { DefaultMatchmakingStrategy } from './domain/matchmaking/default-matchmaking.strategy';
import { MATCHMAKING_PORT } from './domain/matchmaking/matchmaking.types';
import { TrainingManualSeasonRepository } from './repositories/training-manual-season.repository';
import { TrainingMatchRepository } from './repositories/training-match.repository';
import { TrainingMemberRepository } from './repositories/training-member.repository';
import { TrainingParticipantRepository } from './repositories/training-participant.repository';
import { TrainingRoundRepository } from './repositories/training-round.repository';
import { TrainingSessionRepository } from './repositories/training-session.repository';
import { TrainingTeamMemberRepository } from './repositories/training-team-member.repository';
import { TrainingTeamRepository } from './repositories/training-team.repository';
import { TrainingRepository } from './repositories/training.repository';
import { TrainingAutoCloseService } from './services/training-auto-close.service';
import { TrainingClubRankingCache } from './services/training-club-ranking-cache.service';
import { TrainingCleanupService } from './services/training-cleanup.service';
import { TrainingAuthService } from './services/training-auth.service';
import { TrainingLeaderboardService } from './services/training-leaderboard.service';
import { TrainingClubMemberResolver } from './services/training-club-member-resolver.service';
import { TrainingClubViewService } from './services/training-club-view.service';
import { TrainingParticipantViewService } from './services/training-participant-view.service';
import { TrainingRoundsService } from './services/training-rounds.service';
import { TrainingScoreService } from './services/training-score.service';
import { TrainingSeasonsService } from './services/training-seasons.service';
import { TrainingSessionAuthService } from './services/training-session-auth.service';
import { TrainingSessionsService } from './services/training-sessions.service';
import { TrainingStatsService } from './services/training-stats.service';
import { TrainingTeamsService } from './services/training-teams.service';
import { TrainingsService } from './services/trainings.service';
import { TrainingRealtimeGateway } from './training-realtime.gateway';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            Training,
            TrainingMember,
            TrainingSession,
            TrainingParticipant,
            TrainingTeam,
            TrainingTeamMember,
            TrainingRound,
            TrainingMatch,
            TrainingManualSeason,
        ]),
    ],
    controllers: [
        TrainingController,
        TrainingSessionController,
        TrainingTeamController,
        TrainingRoundController,
        TrainingScoreController,
        TrainingParticipantController,
        TrainingStatsController,
        TrainingClubViewController,
    ],
    providers: [
        TrainingRepository,
        TrainingMemberRepository,
        TrainingSessionRepository,
        TrainingParticipantRepository,
        TrainingTeamRepository,
        TrainingTeamMemberRepository,
        TrainingRoundRepository,
        TrainingMatchRepository,
        TrainingManualSeasonRepository,
        TrainingAuthService,
        TrainingSessionAuthService,
        TrainingsService,
        TrainingSessionsService,
        TrainingTeamsService,
        TrainingRoundsService,
        TrainingScoreService,
        TrainingClubRankingCache,
        TrainingLeaderboardService,
        TrainingSeasonsService,
        TrainingStatsService,
        TrainingParticipantViewService,
        TrainingClubMemberResolver,
        TrainingClubViewService,
        TrainingAutoCloseService,
        TrainingCleanupService,
        TrainingRealtimeGateway,
        { provide: MATCHMAKING_PORT, useClass: DefaultMatchmakingStrategy },
    ],
    exports: [
        TrainingRepository,
        TrainingMemberRepository,
        TrainingSessionRepository,
        TrainingParticipantRepository,
        TrainingTeamRepository,
        TrainingTeamMemberRepository,
        TrainingRoundRepository,
        TrainingMatchRepository,
        TrainingAuthService,
        TrainingSessionAuthService,
        TrainingsService,
        TrainingSessionsService,
        TrainingTeamsService,
        TrainingRoundsService,
        TrainingScoreService,
        TrainingLeaderboardService,
        TrainingParticipantViewService,
        TrainingRealtimeGateway,
        TrainingClubRankingCache,
    ],
})
export class TrainingModule {}
