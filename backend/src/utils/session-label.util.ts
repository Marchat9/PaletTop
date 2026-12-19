const SESSION_DAY = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
});

/** What the app shows for a session without a name: its day alone (same format as the front). */
export function sessionDayLabel(date: Date): string {
    return SESSION_DAY.format(date);
}

/** What the app shows for a session: its name, or else its day. */
export function sessionLabel(session: { name: string | null; date: Date }): string {
    return session.name ?? sessionDayLabel(session.date);
}

/**
 * `label` as is when no session of the day wears it yet, else `label (2)`, `label (3)`... The
 * suffix always fits in `maxLength`: the label is shortened rather than the suffix.
 */
export function uniqueSessionLabel(label: string, taken: string[], maxLength: number): string {
    const used = new Set(taken);
    if (!used.has(label)) {
        return label;
    }
    for (let rank = 2; ; rank++) {
        const suffix = ` (${rank})`;
        const candidate = `${label.slice(0, maxLength - suffix.length).trimEnd()}${suffix}`;
        if (!used.has(candidate)) {
            return candidate;
        }
    }
}
