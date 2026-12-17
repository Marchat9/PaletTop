import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { Training } from './training.entity';

/**
 * A custom season declared by the admin of a training. It may overlap the automatic seasons
 * (1 September to 31 August) and the other custom seasons: a session counts in every season whose
 * period contains it.
 */
@Entity('training_manual_season')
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

    /** Last day of the season (`YYYY-MM-DD`, inclusive). */
    @Column({ type: 'date' })
    endsOn!: string;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt!: Date;
}
