import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TrainingMatch } from 'src/entities/training-match.entity';
import { TrainingParticipant } from 'src/entities/training-participant.entity';
import { TrainingRound } from 'src/entities/training-round.entity';
import { TrainingTeam } from 'src/entities/training-team.entity';
import { TrainingTeamMember } from 'src/entities/training-team-member.entity';
import { MatchStatus } from 'src/enum/status.enum';
import {
    TrainingParticipantStatus,
    TrainingRoundStatus,
    TrainingTeamKind,
} from 'src/enum/training.enum';
import {
    GenerateRoundInput,
    MATCHMAKING_PORT,
    MatchmakingPort,
} from '../domain/matchmaking/matchmaking.types';
import { TrainingRoundRepository } from '../repositories/training-round.repository';
import { TrainingSessionRepository } from '../repositories/training-session.repository';
import {
    TrainingRoundCancelledDto,
    TrainingRoundDto,
    toTrainingRoundDto,
} from '../responses/training-round.dto';
import { assertSessionOpen } from '../utils/session-guard.utils';
import { activeMembers } from '../utils/team-member.utils';
import { AppSettingKey } from 'src/enum/app-setting.enum';
import { AppSettingsService } from 'src/modules/app-settings/app-settings.service';
import { TrainingClubRankingCache } from './training-club-ranking-cache.service';
import { TrainingLeaderboardService } from './training-leaderboard.service';
import { TrainingSessionAuthService } from './training-session-auth.service';
import { TrainingRealtimeGateway } from '../training-realtime.gateway';
import { plateNumbers } from '../domain/matchmaking/plate-numbers';

@Injectable()
export class TrainingRoundsService {
    private readonly logger = new Logger(TrainingRoundsService.name);

    constructor(
        private readonly trainingSessionRepo: TrainingSessionRepository,
        private readonly trainingRoundRepo: TrainingRoundRepository,
        private readonly trainingSessionAuthService: TrainingSessionAuthService,
        private readonly trainingLeaderboardService: TrainingLeaderboardService,
        private readonly trainingRealtimeGateway: TrainingRealtimeGateway,
        @Inject(MATCHMAKING_PORT) private readonly matchmaking: MatchmakingPort,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly appSettingsService: AppSettingsService,
        private readonly clubRankingCache: TrainingClubRankingCache,
    ) {}

    async generateNextRound(sessionCode: string, password: string): Promise<TrainingRoundDto> {
        const session = await this.trainingSessionAuthService.findWithAdminAuth(
            sessionCode,
            password,
        );
        assertSessionOpen(session, this.logger, 'Round generation');

        // The whole session, not only the last round: the rest rotation and the pair rotation both
        // need what happened before.
        const rounds = await this.trainingRoundRepo.findAllBySession(session.id);
        const previousRound = rounds.at(-1) ?? null;
        if (previousRound) {
            const hasUnfinishedMatch = previousRound.matches.some(
                (match) => !match.isBye && match.status !== MatchStatus.VALIDATED,
            );
            if (hasUnfinishedMatch) {
                this.logger.warn(
                    `Round generation refused in session ${sessionCode}: round ${previousRound.roundNumber} has unvalidated matches`,
                );
                throw new BadRequestException(
                    'Tous les matchs du round précédent doivent être validés avant de générer le suivant.',
                );
            }
        }
        const nextRoundNumber = (previousRound?.roundNumber ?? 0) + 1;

        // "Active" FIXED teams = with at least one active member (leftAt null) - a fully dissolved
        // team has no active member left and is naturally excluded here, without a dedicated flag.
        const activeFixedTeams = session.teams
            .filter((team) => team.kind === TrainingTeamKind.FIXED)
            .map((team) => ({
                id: team.id,
                participantIds: activeMembers(team.members).map((m) => m.participant.id),
            }))
            .filter((team) => team.participantIds.length > 0);

        const fixedParticipantIds = new Set(activeFixedTeams.flatMap((t) => t.participantIds));
        const soloParticipantIds = session.participants
            .filter(
                (p) =>
                    p.status === TrainingParticipantStatus.PRESENT &&
                    !fixedParticipantIds.has(p.id),
            )
            .map((p) => p.id);

        if (activeFixedTeams.length === 0 && soloParticipantIds.length === 0) {
            this.logger.warn(`Round generation refused in session ${sessionCode}: nobody present`);
            throw new BadRequestException('Aucun participant présent pour générer un round.');
        }

        const input: GenerateRoundInput = {
            fixedTeams: activeFixedTeams,
            soloParticipantIds,
            config: {
                playersPerTeam: session.playersPerTeam,
                allowedTeamSizes: session.allowedTeamSizes,
                preferTargetTeamSize: session.preferTargetTeamSize,
                plateCount: session.plateCount,
                teamComposition: session.teamComposition,
                avoidSamePartnerConsecutive: session.avoidSamePartnerConsecutive,
                avoidSameOpponentConsecutive: session.avoidSameOpponentConsecutive,
            },
            history: this.buildHistory(rounds, session.playersPerTeam, soloParticipantIds),
            // Levels blend this session (rounds already loaded, matches in memory) with the group's
            // recent sessions, so the learning mode has something to go on from the very first round
            // instead of drawing at random. Guests, with no roster member, are levelled on this
            // session alone.
            levelByParticipant: await this.trainingLeaderboardService.getLevelByParticipant(
                session,
                rounds.flatMap((round) => round.matches ?? []),
                await this.appSettingsService.get(AppSettingKey.TRAINING_LEVEL_HISTORY_DEPTH),
            ),
        };

        const plan = this.matchmaking.generateRound(input);
        // A round made of rests only needs no validation: it could be generated again and again.
        // The UI already explains it before the click; the API must refuse it too.
        if (!plan.matches.some((match) => match.opponentRef !== null)) {
            this.logger.warn(
                `Round generation refused in session ${sessionCode}: no match possible with ${soloParticipantIds.length} solo player(s)`,
            );
            throw new BadRequestException(
                "Aucun match n'est possible avec les joueurs présents et les tailles d'équipe autorisées.",
            );
        }
        const participantById = new Map<string, TrainingParticipant>(
            session.participants.map((p) => [p.id, p]),
        );

        // Round, ephemeral teams/members and matches in a single transaction
        const { savedRound, matchRows } = await this.dataSource.transaction(async (manager) => {
            const roundRepo = manager.getRepository(TrainingRound);
            const teamRepo = manager.getRepository(TrainingTeam);
            const teamMemberRepo = manager.getRepository(TrainingTeamMember);
            const matchRepo = manager.getRepository(TrainingMatch);

            if (previousRound && previousRound.status === TrainingRoundStatus.OPEN) {
                previousRound.status = TrainingRoundStatus.CLOSED;
                await roundRepo.save(previousRound);
            }

            const round = roundRepo.create({
                session,
                roundNumber: nextRoundNumber,
                status: TrainingRoundStatus.OPEN,
            });
            const savedRound = await roundRepo.save(round);

            // Used to build the response in memory afterwards (see below), without re-fetching:
            // fixed teams are already fully loaded through session.teams, ephemeral teams are
            // filled in below as they are created.
            const teamById = new Map<string, TrainingTeam>(
                session.teams
                    .filter((team) => team.kind === TrainingTeamKind.FIXED)
                    .map((team) => [team.id, team]),
            );

            // fixedTeam.id references itself (already a real id); ephemeral teams need to be
            // created to get a real id before matches can reference them.
            const refToTeamId = new Map<string, string>(activeFixedTeams.map((t) => [t.id, t.id]));

            // Teams then members in two batched queries (instead of 2 queries per ephemeral team):
            // the creations are independent of each other, only the member rows need the ids
            // generated by the first batch.
            if (plan.ephemeralTeams.length > 0) {
                const ephemeralTeamRows = plan.ephemeralTeams.map(() =>
                    teamRepo.create({
                        session,
                        round: savedRound,
                        kind: TrainingTeamKind.EPHEMERAL,
                    }),
                );
                const savedEphemeralTeams = await teamRepo.save(ephemeralTeamRows);

                const memberRows = plan.ephemeralTeams.flatMap((ephemeral, index) => {
                    const savedTeam = savedEphemeralTeams[index];
                    refToTeamId.set(ephemeral.tempId, savedTeam.id);
                    const members = ephemeral.participantIds.map((participantId) =>
                        teamMemberRepo.create({
                            team: savedTeam,
                            participant: participantById.get(participantId),
                            kind: TrainingTeamKind.EPHEMERAL,
                            leftAt: null,
                        }),
                    );
                    savedTeam.members = members;
                    teamById.set(savedTeam.id, savedTeam);
                    return members;
                });
                await teamMemberRepo.save(memberRows);
            }

            const plates = plateNumbers(
                plan.matches.map((m) => ({ isBye: m.opponentRef === null })),
            );
            const matchRows = plan.matches.map((m, index) =>
                matchRepo.create({
                    round: savedRound,
                    session,
                    status: MatchStatus.PENDING,
                    teamA: teamById.get(refToTeamId.get(m.teamRef)!)!,
                    teamB: m.opponentRef ? teamById.get(refToTeamId.get(m.opponentRef)!)! : null,
                    isBye: m.opponentRef === null,
                    plateNumber: plates[index],
                }),
            );
            await matchRepo.save(matchRows);

            return { savedRound, matchRows };
        });

        await this.trainingSessionRepo.touchLastActivity(session.id);

        const byeCount = matchRows.filter((match) => match.isBye).length;
        this.logger.log(
            `Round ${nextRoundNumber} generated in session ${sessionCode} (${matchRows.length - byeCount} matches, ${byeCount} byes)`,
        );

        const roundDto = toTrainingRoundDto({ ...savedRound, matches: matchRows });
        this.trainingRealtimeGateway.emitRoundGenerated(sessionCode, roundDto);
        return roundDto;
    }

    /**
     * Cancels the latest round, as if it had never been generated: its matches and ephemeral teams
     * go with it, the round before becomes the current one again. Scores already entered in it are
     * lost, hence the explicit confirmation. The pairings never depend on the scores, and the rest
     * and partner history is read from the rounds in the database, so nothing else needs undoing.
     */
    async cancelLastRound(
        sessionCode: string,
        password: string,
        confirmLoseScores: boolean,
    ): Promise<TrainingRoundCancelledDto> {
        const session = await this.trainingSessionAuthService.findWithAdminAuth(
            sessionCode,
            password,
        );
        assertSessionOpen(session, this.logger, 'Round cancellation');

        const round = await this.trainingRoundRepo.findLatestBySession(session.id);
        if (!round) {
            // Who, from where and in which session: the request context adds ip, role and code.
            this.logger.warn({
                event: 'round.cancel_refused',
                message: 'Round cancellation refused: no round yet',
                reason: 'no_round',
            });
            throw new BadRequestException("Aucun round n'a encore été généré dans cette séance.");
        }

        const startedMatches = round.matches.filter(
            (match) => !match.isBye && match.status !== MatchStatus.PENDING,
        );
        if (startedMatches.length > 0 && !confirmLoseScores) {
            this.logger.warn({
                event: 'round.cancel_refused',
                message: 'Round cancellation refused: scores would be lost, not confirmed',
                reason: 'scores_not_confirmed',
                roundNumber: round.roundNumber,
                lostMatches: startedMatches.length,
            });
            throw new BadRequestException(
                `${startedMatches.length} match(s) du round ${round.roundNumber} ont commencé : leurs scores seraient perdus. Confirmez pour annuler quand même.`,
            );
        }

        const previousRound =
            round.roundNumber > 1
                ? await this.trainingRoundRepo.findBySessionAndNumber(
                      session.id,
                      round.roundNumber - 1,
                  )
                : null;

        // Matches and ephemeral teams go with the round (ON DELETE CASCADE).
        await this.dataSource.transaction(async (manager) => {
            const roundRepo = manager.getRepository(TrainingRound);
            await roundRepo.delete(round.id);
            if (previousRound) {
                await roundRepo.update(previousRound.id, { status: TrainingRoundStatus.OPEN });
            }
        });
        if (previousRound) {
            previousRound.status = TrainingRoundStatus.OPEN;
        }
        await this.trainingSessionRepo.touchLastActivity(session.id);

        this.logger.log({
            event: 'round.cancelled',
            message: 'Training round cancelled',
            roundNumber: round.roundNumber,
            lostMatches: startedMatches.length,
            reopenedRound: previousRound?.roundNumber ?? null,
        });

        const cancelled: TrainingRoundCancelledDto = {
            roundNumber: round.roundNumber,
            cancelledMatchIds: round.matches.map((match) => match.id),
            previousRound: previousRound ? toTrainingRoundDto(previousRound) : null,
        };
        this.trainingRealtimeGateway.emitRoundCancelled(sessionCode, cancelled);

        // Validated matches took points to the leaderboards: the club ranking is cached on the
        // server, so it is invalidated before being recomputed, not just rebroadcast.
        if (round.matches.some((match) => match.status === MatchStatus.VALIDATED)) {
            this.clubRankingCache.invalidate(session.training?.id);
            await this.broadcastLeaderboards(session.id, sessionCode);
        }
        return cancelled;
    }

    /** The cancellation is already committed: a failure here is logged, never reported. */
    private async broadcastLeaderboards(sessionId: string, sessionCode: string): Promise<void> {
        try {
            const leaderboard =
                await this.trainingLeaderboardService.getLeaderboardBySessionId(sessionId);
            this.trainingRealtimeGateway.emitLeaderboardUpdated(sessionCode, leaderboard);
            const clubLeaderboard =
                await this.trainingLeaderboardService.getClubLeaderboard(sessionCode);
            this.trainingRealtimeGateway.emitClubLeaderboardUpdated(sessionCode, clubLeaderboard);
        } catch (error: unknown) {
            this.logger.error(
                `Leaderboard broadcast failed after a round cancellation (session ${sessionCode})`,
                error,
            );
        }
    }

    async getRound(sessionCode: string, roundNumber: number): Promise<TrainingRoundDto> {
        const session = await this.trainingSessionRepo.findByCodeOrThrow(sessionCode);
        const round = await this.trainingRoundRepo.findBySessionAndNumber(session.id, roundNumber);
        if (!round) {
            this.logger.warn(`Round ${roundNumber} not found in session ${sessionCode}`);
            throw new NotFoundException('Round introuvable pour cette session.');
        }
        return toTrainingRoundDto(round);
    }

    async listRounds(sessionCode: string): Promise<TrainingRoundDto[]> {
        const session = await this.trainingSessionRepo.findByCodeOrThrow(sessionCode);
        const rounds = await this.trainingRoundRepo.findAllBySession(session.id);
        return rounds.map(toTrainingRoundDto);
    }

    /**
     * What the session has produced so far: the pairs and match-ups of each round, most recent
     * first, how many times each participant has rested (missed rounds included) and played in a
     * fallback-size team.
     *
     * Partners are derived ONLY from EPHEMERAL teams (a FIXED team is meant to play together, that
     * is not a repetition to avoid). The "opponent" identity is canonical (fixedTeamId or sorted
     * participantIds) because the TrainingTeam id of an ephemeral team never survives from one
     * round to the next.
     */
    private buildHistory(
        rounds: TrainingRound[],
        playersPerTeam: number,
        soloParticipantIds: string[],
    ): GenerateRoundInput['history'] {
        const sitOutCountByParticipant: Record<string, number> = {};
        const fallbackCountByParticipant: Record<string, number> = {};
        const recentRounds = [];

        for (const round of rounds) {
            const partnerPairs: [string, string][] = [];
            const opponentCanonicalPairs: [string, string][] = [];
            const fallbackParticipantIds: string[] = [];
            const restingParticipantIds: string[] = [];

            for (const match of round.matches ?? []) {
                if (match.isBye) {
                    for (const participantId of this.activeMemberIds(match.teamA)) {
                        sitOutCountByParticipant[participantId] =
                            (sitOutCountByParticipant[participantId] ?? 0) + 1;
                        restingParticipantIds.push(participantId);
                    }
                    continue;
                }

                this.collectPartnerPairs(match.teamA, partnerPairs);
                this.collectFallbackPlayers(match.teamA, playersPerTeam, fallbackParticipantIds);
                if (match.teamB) {
                    this.collectPartnerPairs(match.teamB, partnerPairs);
                    this.collectFallbackPlayers(
                        match.teamB,
                        playersPerTeam,
                        fallbackParticipantIds,
                    );
                    opponentCanonicalPairs.push([
                        this.canonicalTeamId(match.teamA),
                        this.canonicalTeamId(match.teamB),
                    ]);
                }
            }

            for (const participantId of fallbackParticipantIds) {
                fallbackCountByParticipant[participantId] =
                    (fallbackCountByParticipant[participantId] ?? 0) + 1;
            }
            // A round missed (checked in late, or away for a while) counts as a rest: otherwise a
            // late arrival, with no rest at all, would be benched first until they "caught up".
            // Every member, including those who left the team since: they did play that round.
            const inRound = new Set(
                (round.matches ?? [])
                    .flatMap((match) => [match.teamA, match.teamB])
                    .flatMap((team) => (team?.members ?? []).map((m) => m.participant.id)),
            );
            for (const participantId of soloParticipantIds) {
                if (inRound.has(participantId)) continue;
                sitOutCountByParticipant[participantId] =
                    (sitOutCountByParticipant[participantId] ?? 0) + 1;
                restingParticipantIds.push(participantId);
            }

            recentRounds.unshift({
                partnerPairs,
                opponentCanonicalPairs,
                fallbackParticipantIds,
                restingParticipantIds,
            });
        }

        return { recentRounds, sitOutCountByParticipant, fallbackCountByParticipant };
    }

    /** Members of an ephemeral team whose size is not the session target (a fallback size). */
    private collectFallbackPlayers(
        team: TrainingTeam,
        playersPerTeam: number,
        participantIds: string[],
    ): void {
        if (team.kind !== TrainingTeamKind.EPHEMERAL) return;
        const ids = this.activeMemberIds(team);
        if (ids.length !== playersPerTeam) participantIds.push(...ids);
    }

    private canonicalTeamId(team: TrainingTeam): string {
        if (team.kind === TrainingTeamKind.FIXED) return team.id;
        return this.activeMemberIds(team).sort().join(',');
    }

    private collectPartnerPairs(team: TrainingTeam, pairs: [string, string][]): void {
        if (team.kind !== TrainingTeamKind.EPHEMERAL) return;
        const ids = this.activeMemberIds(team);
        for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) {
                pairs.push([ids[i], ids[j]]);
            }
        }
    }

    private activeMemberIds(team: TrainingTeam): string[] {
        return activeMembers(team.members).map((m) => m.participant.id);
    }
}
