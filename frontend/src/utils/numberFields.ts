import { zodResolver } from '@hookform/resolvers/zod';
import type { FieldValues, Resolver } from 'react-hook-form';
import { z } from 'zod';

/** The largest values the database can hold. These are technical limits, not business rules. */
export const MAX_QUANTITY = 2147483647;
export const MAX_AMOUNT = 9999999999.99;
export const TOO_MANY = `Must not be more than ${MAX_QUANTITY}`;
export const TOO_EXPENSIVE = `Must not be more than ${MAX_AMOUNT}`;

/** Stands for text that a browser shows in a number field but cannot read. */
const UNREADABLE = 'not a number';

/** Without this, z.coerce.number() reads an empty field as 0. */
export function emptyAsMissing<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema,
  );
}

/**
 * Like zodResolver, but tells an empty number field from text such as "415e".
 * Browsers give '' for both, although the text is still visible. Only the field itself knows.
 */
export function numberFormResolver<Input extends FieldValues, Output>(
  schema: z.ZodType<Output, Input>,
): Resolver<Input, unknown, Output> {
  const resolve = zodResolver(schema);
  return (values, context, options) => {
    const read: Record<string, unknown> = { ...values };
    for (const [name, field] of Object.entries(options.fields)) {
      const input = field?.ref;
      if (input instanceof HTMLInputElement && input.isConnected && input.validity.badInput) {
        read[name] = UNREADABLE;
      }
    }
    return resolve(read as Input, context, options);
  };
}
