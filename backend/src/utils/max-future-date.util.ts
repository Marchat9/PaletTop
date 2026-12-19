import { ValidateBy, ValidationOptions } from 'class-validator';

export const MAX_FUTURE_DATE_MESSAGE = 'La date ne peut pas dépasser un an à partir d’aujourd’hui.';

/** The latest date accepted for a session or a season: one year from now. */
export function oneYearFromNow(now: Date = new Date()): Date {
    const limit = new Date(now);
    limit.setFullYear(limit.getFullYear() + 1);
    return limit;
}

/** `AAAA-MM-JJ` of {@link oneYearFromNow}, in UTC, the way the dates of a season are written. */
function oneYearFromNowDay(): string {
    return oneYearFromNow().toISOString().slice(0, 10);
}

/**
 * A `AAAA-MM-JJ` text no later than one year from now. A text that is not a date is left to the
 * other validators.
 */
export function IsNotMoreThanOneYearAhead(validationOptions?: ValidationOptions) {
    return ValidateBy(
        {
            name: 'isNotMoreThanOneYearAhead',
            validator: {
                validate: (value: unknown) =>
                    typeof value !== 'string' ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
                    value <= oneYearFromNowDay(),
                defaultMessage: () => MAX_FUTURE_DATE_MESSAGE,
            },
        },
        validationOptions,
    );
}
