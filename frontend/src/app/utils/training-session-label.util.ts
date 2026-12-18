const SESSION_DAY = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
});

/** A session is shown by its name, or else by its day alone: the time of day is never shown. */
export function trainingSessionLabel(session: { name: string | null; date: string }): string {
  return session.name ?? SESSION_DAY.format(new Date(session.date));
}
