/**
 * Two people of a club or of a session must be told apart: names are compared regardless of case
 * and of the spaces around them.
 */
export function sameName(a: string, b: string): boolean {
    return nameKey(a) === nameKey(b);
}

/** The form under which two names are the same person (see sameName). */
export function nameKey(name: string): string {
    return name.trim().toLocaleLowerCase('fr');
}
