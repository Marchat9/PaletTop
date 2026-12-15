/** What to show of a caught value, which is not always an Error. */
export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
