import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { Training } from './training.entity';
import { TrainingParticipant } from './training-participant.entity';
import { TrainingTeam } from './training-team.entity';
import { TrainingRound } from './training-round.entity';
import {
    TrainingSessionClosedBy,
    TrainingSessionStatus,
    TrainingTeamComposition,
} from 'src/enum/training.enum';

@Entity('training_session')
export class TrainingSession {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @ManyToOne(() => Training, (training) => training.sessions, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'training_id' })
    training!: Training;

    @Column({ unique: true })
    code!: string;

    @Column({ type: 'timestamptz' })
    date!: Date;

    /** Optional label chosen by the admin to tell two sessions of the same day apart. */
    @Column({ type: 'varchar', length: 60, nullable: true })
    name!: string | null;

    @Column({
        type: 'enum',
        enum: TrainingSessionStatus,
        default: TrainingSessionStatus.OPEN,
    })
    status!: TrainingSessionStatus;

    /** False when the admin left this session out of every season's statistics. */
    @Column({ name: 'counts_in_stats', default: true })
    countsInStats!: boolean;

    @Column({ type: 'int' })
    playersPerTeam!: number;

    /** Team sizes the generator may use, target size included. */
    @Column({ type: 'int', array: true, default: () => "'{}'" })
    allowedTeamSizes!: number[];

    /**
     * Trade-off settled at creation: keep the requested team size even if some players rest
     * (`true`), or let everyone play and adjust the sizes (`false`).
     */
    @Column({ default: false })
    preferTargetTeamSize!: boolean;

    /** Simultaneous matches allowed: extra teams wait for the next round. */
    @Column({ type: 'int', default: 99 })
    plateCount!: number;

    @Column({
        type: 'enum',
        enum: TrainingTeamComposition,
        default: TrainingTeamComposition.RANDOM,
    })
    teamComposition!: TrainingTeamComposition;

    @Column({ default: true })
    avoidSamePartnerConsecutive!: boolean;

    @Column({ default: true })
    avoidSameOpponentConsecutive!: boolean;

    @Column({ type: 'int' })
    pointsPerGame!: number;

    @Column({ type: 'timestamptz' })
    lastActivityAt!: Date;

    @Column({ type: 'timestamptz', nullable: true })
    closedAt!: Date | null;

    /** Null while open, and on the sessions closed before it was recorded. */
    @Column({ name: 'closed_by', type: 'enum', enum: TrainingSessionClosedBy, nullable: true })
    closedBy!: TrainingSessionClosedBy | null;

    /**
     * Status the session had when the super-admin cancelled it (OPEN or CLOSED), so that a restore
     * puts it back as it was; null when not cancelled, and on the sessions cancelled before it was
     * recorded. Shares the enum type of `status`.
     */
    @Column({
        name: 'cancelled_from_status',
        type: 'enum',
        enum: TrainingSessionStatus,
        enumName: 'training_session_status_enum',
        nullable: true,
    })
    cancelledFromStatus!: TrainingSessionStatus | null;

    /** Who had closed the session before it was cancelled; shares the enum type of `closed_by`. */
    @Column({
        name: 'cancelled_from_closed_by',
        type: 'enum',
        enum: TrainingSessionClosedBy,
        enumName: 'training_session_closed_by_enum',
        nullable: true,
    })
    cancelledFromClosedBy!: TrainingSessionClosedBy | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;

    @OneToMany(() => TrainingParticipant, (participant) => participant.session)
    participants!: TrainingParticipant[];

    @OneToMany(() => TrainingTeam, (team) => team.session)
    teams!: TrainingTeam[];

    @OneToMany(() => TrainingRound, (round) => round.session)
    rounds!: TrainingRound[];
}
