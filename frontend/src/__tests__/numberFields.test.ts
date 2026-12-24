import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { emptyAsMissing } from '../utils/numberFields';

describe('emptyAsMissing', () => {
  const required = emptyAsMissing(z.coerce.number('Enter a price').min(0));
  const optional = emptyAsMissing(z.coerce.number('Enter a number').min(0).optional());

  it.each(['', '   ', '\t', undefined])('never reads %j as 0', (value) => {
    expect(required.safeParse(value).error?.issues[0].message).toBe('Enter a price');
    expect(optional.parse(value)).toBeUndefined();
  });

  it.each([['0', 0], [0, 0], ['0.00', 0], [' 249.05 ', 249.05], ['9999999999.99', 9999999999.99]])(
    'reads %j as %d', (value, expected) => {
      expect(required.parse(value)).toBe(expected);
      expect(optional.parse(value)).toBe(expected);
    });

  it.each(['415e', 'abc', '-0.01'])('refuses %j in both kinds of field', (value) => {
    expect(required.safeParse(value).success).toBe(false);
    expect(optional.safeParse(value).success).toBe(false);
  });
});
