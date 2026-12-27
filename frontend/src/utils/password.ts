import { z } from 'zod';

export const PASSWORD_HINT = 'At least 8 characters, with a letter and a number';

/** The same rule as on the server. */
export const newPassword = z.string().min(1, 'Enter a password').regex(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, PASSWORD_HINT);
