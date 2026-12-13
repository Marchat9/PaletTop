import { Team } from 'src/entities/team.entity';

/** What identifies a team on a public screen: never its code, its club or its players. */
export interface TeamRefDto {
    id: string;
    /** Position of the team in its tournament. */
    number: number;
    /** Absent when the admin gave none. */
    name: string | null;
}

export function toTeamRefDto(team: Pick<Team, 'id' | 'number' | 'name'>): TeamRefDto {
    return { id: team.id, number: team.number, name: team.name };
}
