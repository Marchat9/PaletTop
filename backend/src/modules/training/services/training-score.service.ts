import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingSession } from 'src/entities/training-session.entity';
import { TrainingTeam } from 'src/entities/training-team.entity';
import { MatchStatus } from 'src/enum/status.enum';
import { TrainingParticipantStatus, TrainingRoundStatus } from 'src/enum/training.enum';
import { TrainingMatchRepository } from '../repositories/training-match.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import { TrainingMatchDto, toTrainingMatchDto } from '../responses/training-round.dto';
import { assertSessionOpen } from '../utils/session-guard.utils';
import { ExpectedScore, isSameScore, staleScoreError } from 'src/utils/score-conflict.util';
import { TrainingSessionAuthService } from './training-session-auth.service';
import { TrainingLeaderboardService } from './training-leaderboard.service';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingRealtimeGateway } from '../training-realtime.gateway';
import { setRequestRole } from 'src/modules/logging/request-context';

const NOT_VALIDATED = [MatchStatus.PENDING, MatchStatus.ONGOING, MatchStatus.ENDED];

@Injectable()
export class TrainingScoreService {
    private readonly logger = new Logger(TrainingScoreService.name);

    constructor(
        private readonly trainingMatchRepo: TrainingMatchRepository,
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingSessionAuthService: TrainingSessionAuthService,
        private readonly trainingLeaderboardService: TrainingLeaderboardService,
        private readonly trainingRealtimeGateway: TrainingRealtimeGateway,
        private readonly clubRankingCache: TrainingClubRankingCache,
    ) {}

    async startMatch(
        sessionCode: string,
        matchId: string,
        participantCode: string,
    ): Promise<TrainingMatchDto> {
        const { match, session } = await this.findMatchWithParticipantAuth(
            sessionCode,
            matchId,
            participantCode,
        );
        assertSessionOpen(session, this.logger, 'Match start');

        this.rejectBye(match, sessionCode);
        if (match.status !== MatchStatus.PENDING) {
            this.logger.warn(`Match ${matchId} of session ${sessionCode} is already started`);
            throw new BadRequestException('Le match est déjà démarré.');
        }

        match.status = MatchStatus.ONGOING;
        match.startedAt = new Date();
        // Independent writes (match vs session): no reason to serialize them.
        const [[saved]] = await Promise.all([
            this.trainingMatchRepo.save([match]),
            this.trainingSessionRepo.touchLastActivity(session.id),
        ]);
        this.logger.log(`Match ${matchId} started (training session: ${sessionCode})`);
        return this.emitMatchUpdate(sessionCode, session, saved);
    }

    async updateScore(
        sessionCode: string,
        matchId: string,
        participantCode: string,
        scoreA: number,
        scoreB: number,
        expectedScore: ExpectedScore | null = null,
    ): Promise<TrainingMatchDto> {
        const { match, session } = await this.findMatchWithParticipantAuth(
            sessionCode,
            matchId,
            participantCode,
        );
        assertSessionOpen(session, this.logger, 'Score update');

        this.rejectBye(match, sessionCode);
        if (match.status === MatchStatus.VALIDATED) {
            this.logger.warn(
                `Score update refused: match ${matchId} of session ${sessionCode} is already validated`,
            );
            throw new BadRequestException(
                "Le score d'un match validé ne peut pas être modifié par un joueur.",
            );
        }
        if (expectedScore && !isSameScore(match, expectedScore)) {
            throw staleScoreError(this.logger, matchId, `training session ${sessionCode}`);
        }

        this.validateScores(scoreA, scoreB, session.pointsPerGame, matchId, sessionCode);
        const isFinished = this.isMatchFinished(scoreA, scoreB, session.pointsPerGame);
        const wasEnded = match.status === MatchStatus.ENDED;

        match.scoreA = scoreA;
        match.scoreB = scoreB;
        match.status = isFinished ? MatchStatus.ENDED : MatchStatus.ONGOING;
        match.finishedAt = isFinished ? new Date() : null;
        // A player can enter a score without having gone through startMatch first (nothing forces
        // it product-wise): startedAt must still be set as soon as the match leaves PENDING,
        // otherwise an ONGOING/ENDED match ends up with a null start date.
        if (!match.startedAt) {
            match.startedAt = new Date();
        }

        const updated = await this.trainingMatchRepo.updateIfStatus(
            matchId,
            NOT_VALIDATED,
            {
                scoreA: match.scoreA,
                scoreB: match.scoreB,
                status: match.status,
                finishedAt: match.finishedAt,
                startedAt: match.startedAt,
            },
            expectedScore,
        );
        if (!updated) {
            // Scored by the other team in the meantime, or validated by it: the latter must not
            // be reopened.
            const latest = await this.trainingMatchRepo.findByIdInSession(matchId, session.id);
            if (expectedScore && latest?.status !== MatchStatus.VALIDATED) {
                throw staleScoreError(this.logger, matchId, `training session ${sessionCode}`);
            }
            throw new BadRequestException(
                "Le match vient d'être validé : le score ne peut plus changer.",
            );
        }
        await this.trainingSessionRepo.touchLastActivity(session.id);
        // Only the end of the match is logged: every point entered would flood the logs.
        if (isFinished && !wasEnded) {
            this.logger.log(
                `Match ${matchId} ended ${scoreA}-${scoreB} (training session: ${sessionCode})`,
            );
        }
        return this.emitMatchUpdate(sessionCode, session, match);
    }

    async validateMatch(
        sessionCode: string,
        matchId: string,
        participantCode: string,
        opponentParticipantCode: string,
        expectedScore: ExpectedScore | null = null,
    ): Promise<TrainingMatchDto> {
        const { match, session } = await this.findMatchWithParticipantAuth(
            sessionCode,
            matchId,
            participantCode,
        );
        // Like an admin correction: a closed session's leaderboards are final.
        assertSessionOpen(session, this.logger, 'Match validation');

        this.rejectBye(match, sessionCode);
        if (match.status !== MatchStatus.ENDED) {
            this.logger.warn(
                `Validation refused: match ${matchId} of session ${sessionCode} is not ended (${match.status})`,
            );
            throw new BadRequestException("Le match doit être terminé avant d'être validé.");
        }

        const isParticipantOnTeamA = this.hasParticipantCode(match.teamA, participantCode);
        const opponentTeam = isParticipantOnTeamA ? match.teamB : match.teamA;
        if (!opponentTeam || !this.hasParticipantCode(opponentTeam, opponentParticipantCode)) {
            this.logger.warn(
                `Validation refused: wrong opponent code for match ${matchId} of session ${sessionCode}`,
            );
            throw new BadRequestException('Code participant adverse incorrect.');
        }
        // The player validates the score on their screen: one they never saw is not confirmed.
        if (expectedScore && !isSameScore(match, expectedScore)) {
            throw staleScoreError(this.logger, matchId, 'validation');
        }

        match.status = MatchStatus.VALIDATED;
        match.finishedAt = match.finishedAt ?? new Date();

        // Two validations at once: only the first one goes through, so the leaderboard is
        // recomputed and broadcast once.
        const validated = await this.trainingMatchRepo.updateIfStatus(
            matchId,
            [MatchStatus.ENDED],
            {
                status: match.status,
                finishedAt: match.finishedAt,
            },
            expectedScore,
        );
        if (!validated) {
            // Not validated meanwhile: the other team changed the score after it was read.
            const latest = await this.trainingMatchRepo.findByIdInSession(matchId, session.id);
            if (expectedScore && latest && latest.status !== MatchStatus.VALIDATED) {
                throw staleScoreError(this.logger, matchId, 'validation');
            }
            throw new BadRequestException(
                'Le match a déjà été validé ou son score vient de changer.',
            );
        }
        await this.trainingSessionRepo.touchLastActivity(session.id);
        this.logger.log(
            `Match ${matchId} validated ${match.scoreA}-${match.scoreB} (training session: ${sessionCode})`,
        );
        return this.emitMatchUpdate(sessionCode, session, match);
    }

    async adminUpdateScore(
        sessionCode: string,
        matchId: string,
        password: string,
        scoreA: number,
        scoreB: number,
    ): Promise<TrainingMatchDto> {
        const session = await this.trainingSessionAuthService.findWithAdminAuth(
            sessionCode,
            password,
        );
        assertSessionOpen(session, this.logger, 'Admin score correction');
        const match = await this.trainingMatchRepo.findByIdInSession(matchId, session.id);
        if (!match) {
            this.logger.warn(`Match ${matchId} not found in session ${sessionCode}`);
            throw new NotFoundException('Match introuvable.');
        }
        this.rejectBye(match, sessionCode);

        this.validateScores(scoreA, scoreB, session.pointsPerGame, matchId, sessionCode);
        const isFinished = this.isMatchFinished(scoreA, scoreB, session.pointsPerGame);
        // Only the latest round blocks the next generation: reopened in an older round, the match
        // would stay ONGOING for ever and silently drop out of the leaderboard.
        if (match.round.status === TrainingRoundStatus.CLOSED && !isFinished) {
            this.logger.warn(
                `Admin correction refused: match ${matchId} of session ${sessionCode} is in a closed round`,
            );
            throw new BadRequestException(
                `Ce round est clôturé : le score corrigé doit rester final (${session.pointsPerGame} points pour une équipe).`,
            );
        }

        const wasValidated = match.status === MatchStatus.VALIDATED;

        match.scoreA = scoreA;
        match.scoreB = scoreB;
        match.status = this.nextStatusForAdminEdit(isFinished);
        match.finishedAt = isFinished ? (match.finishedAt ?? new Date()) : null;
        // An admin correction can start or validate a match that is still PENDING (never started by
        // a player): startedAt must still be set, otherwise an ONGOING/VALIDATED match keeps a null
        // start date for ever.
        if (!match.startedAt) {
            match.startedAt = isFinished ? match.finishedAt : new Date();
        }

        const [[saved]] = await Promise.all([
            this.trainingMatchRepo.save([match]),
            this.trainingSessionRepo.touchLastActivity(session.id),
        ]);
        this.logger.log(
            `Admin corrected match ${matchId} to ${scoreA}-${scoreB} (training session: ${sessionCode}, now ${match.status})`,
        );
        // Reopening a validated match removes its points from the leaderboard: it must be
        // rebroadcast on the way out of VALIDATED too, not only on the way in - otherwise clients
        // keep showing points that no longer count.
        return this.emitMatchUpdate(sessionCode, session, saved, wasValidated);
    }

    private async emitMatchUpdate(
        sessionCode: string,
        session: TrainingSession,
        match: TrainingMatch,
        wasValidated = false,
    ): Promise<TrainingMatchDto> {
        const dto = toTrainingMatchDto(match);
        this.trainingRealtimeGateway.emitMatchUpdated(sessionCode, dto);
        if (match.status === MatchStatus.VALIDATED || wasValidated) {
            // The club ranking just moved (a match validated, or a validated one reopened).
            this.clubRankingCache.invalidate(session.training?.id);
            // The session already loaded by the caller is reused: no need to resolve it by code
            // just for its id.
            const leaderboard = await this.trainingLeaderboardService.getLeaderboardBySessionId(
                session.id,
            );
            this.trainingRealtimeGateway.emitLeaderboardUpdated(sessionCode, leaderboard);
            await this.emitClubLeaderboardIfRoundOver(sessionCode, match);
        }
        return dto;
    }

    /**
     * The club leaderboard only moves with a finished round: computed once then, for every phone.
     * Every other match of the round validated means the round is over now (this one validated)
     * or was over before this correction (this one validated before): either way the players must
     * see the new totals.
     *
     * The score is already committed: a failure here is logged, never reported to the caller.
     */
    private async emitClubLeaderboardIfRoundOver(
        sessionCode: string,
        match: TrainingMatch,
    ): Promise<void> {
        try {
            const roundId = match.round?.id;
            if (
                !roundId ||
                !(await this.trainingMatchRepo.areOthersValidatedInRound(roundId, match.id))
            ) {
                return;
            }
            const clubLeaderboard =
                await this.trainingLeaderboardService.getClubLeaderboard(sessionCode);
            this.trainingRealtimeGateway.emitClubLeaderboardUpdated(sessionCode, clubLeaderboard);
            this.logger.log(
                `Club leaderboard broadcast: round ${match.round.roundNumber} over (training session: ${sessionCode})`,
            );
        } catch (error: unknown) {
            this.logger.error(
                `Club leaderboard broadcast failed for match ${match.id} of session ${sessionCode}`,
                error,
            );
        }
    }

    // Admin correction of a score: a score that reaches pointsPerGame validates the match directly
    // (whatever its previous status, including PENDING never started by a player). Otherwise the
    // match is or stays ONGOING: a PENDING match becomes ongoing (the admin has just given it a
    // score, a player must no longer be able to "start" it on top of that), and a match already
    // ENDED/VALIDATED is reopened.
    private nextStatusForAdminEdit(isFinished: boolean): MatchStatus {
        return isFinished ? MatchStatus.VALIDATED : MatchStatus.ONGOING;
    }

    private rejectBye(match: TrainingMatch, sessionCode: string): void {
        if (match.isBye) {
            this.logger.warn(`Score refused: match ${match.id} of session ${sessionCode} is a bye`);
            throw new BadRequestException('Un match bye ne peut pas recevoir de score.');
        }
    }

    private isMatchFinished(scoreA: number, scoreB: number, pointsPerGame: number): boolean {
        return scoreA >= pointsPerGame || scoreB >= pointsPerGame;
    }

    private validateScores(
        scoreA: number,
        scoreB: number,
        max: number,
        matchId: string,
        sessionCode: string,
    ): void {
        if (scoreA > max || scoreB > max || (scoreA === max && scoreB === max)) {
            this.logger.warn(
                `Score ${scoreA}-${scoreB} refused for match ${matchId} of session ${sessionCode} (max ${max})`,
            );
            throw new BadRequestException(
                `Les scores ne peuvent pas dépasser ${max} points par partie et les deux équipes ne peuvent pas avoir ${max} points toutes les deux.`,
            );
        }
    }

    private hasParticipantCode(team: TrainingTeam, code: string): boolean {
        return (team.members ?? []).some((m) => m.participant.code === code);
    }

    private async findMatchWithParticipantAuth(
        sessionCode: string,
        matchId: string,
        participantCode: string,
    ): Promise<{ match: TrainingMatch; session: TrainingSession }> {
        const session = await this.trainingSessionRepo.findByCodeOrThrow(sessionCode);

        const match = await this.trainingMatchRepo.findByIdInSession(matchId, session.id);
        if (!match) {
            this.logger.warn(`Match ${matchId} not found in session ${sessionCode}`);
            throw new NotFoundException('Match introuvable.');
        }

        // No filter on leftAt (product decision): a participant detached from a fixed team after
        // playing this very match must still be able to interact with it.
        const isOnTeamA = this.hasParticipantCode(match.teamA, participantCode);
        const isOnTeamB = match.teamB
            ? this.hasParticipantCode(match.teamB, participantCode)
            : false;
        if (!isOnTeamA && !isOnTeamB) {
            this.logger.warn(
                `Invalid participant code for match ${matchId} of session ${sessionCode}`,
            );
            throw new BadRequestException('Code participant invalide pour ce match.');
        }

        // Removed from the session by the admin: the player page already says so, the API must
        // agree. The match is then the admin's to finish.
        const acting = [...(match.teamA.members ?? []), ...(match.teamB?.members ?? [])].find(
            (m) => m.participant.code === participantCode,
        )?.participant;
        if (acting?.status === TrainingParticipantStatus.LEFT) {
            this.logger.warn(
                `Match action refused: participant left session ${sessionCode} (match ${matchId})`,
            );
            throw new BadRequestException(
                "Vous avez été retiré(e) de la séance : ce match est désormais géré par l'organisateur.",
            );
        }

        setRequestRole('joueur', sessionCode);
        return { match, session };
    }
}
