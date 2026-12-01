import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
} from 'typeorm';
import { Training } from './training.entity';

/**
 * A season declared by the admin of a training. It replaces the automatic seasons
 * (1 September to 31 August) from its start until its end, the next manual season or the switch
 * back to automatic seasons.
 */
@Entity('training_manual_season')
@Unique(['training', 'startsOn'])
export class TrainingManualSeason {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @ManyToOne(() => Training, (training) => training.manualSeasons, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'training_id' })
    training!: Training;

    @Column()
    name!: string;

    /** First day of the season (`YYYY-MM-DD`). */
    @Column({ type: 'date' })
    startsOn!: string;

    /** Last day of the season (`YYYY-MM-DD`, inclusive), null when no end is planned. */
    @Column({ type: 'date', nullable: true })
    endsOn!: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;
}
