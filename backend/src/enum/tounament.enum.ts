/** What identifies a team on every tournament screen. */
export enum TeamDisplay {
    /** Its name, or « Équipe N » when it has none. */
    NAME = 'name',
    /** Its name, with its players under it. */
    NAME_PLAYERS = 'name_players',
    /** Its players, with its number in a badge. */
    NUMBER_PLAYERS = 'number_players',
    /** Its players only. */
    PLAYERS = 'players',
}
export enum CompetitionMode {
    STANDARD = 'standard',
    UP_DOWN = 'up_down',
    CHAMPIONSHIP = 'championship',
}
export enum ScoreCalculation {
    VICTORY_GOAL_AVERAGE = 'victory_goal_average',
    VICTORY_BEST_DEFEATS = 'victory_best_defeats',
    VICTORY_POINTS_SCORED = 'victory_points_scored',
    TOURNAMENT_SCORE = 'tournament_score',
}
/** How the first round of an elimination bracket is placed. */
export enum EliminationSeeding {
    /** Seeds by qualifying rank in a fixed tree; the byes go to the best seeds. */
    PYRAMIDAL = 'pyramidal',
    /** Byes, pairs and slots drawn with the seed, within the draw constraints. */
    RANDOM = 'random',
}
/** How the up-down rounds after the first one are paired. */
export enum PairingMode {
    /** Every round is drawn. */
    RANDOM = 'random',
    /** Swiss system, Dutch variant: same wins, top half of the group against the bottom half. */
    DUTCH = 'dutch',
    /** Ranking neighbours: 1st against 2nd, 3rd against 4th, within the constraints when possible. */
    NEIGHBORS = 'neighbors',
}
