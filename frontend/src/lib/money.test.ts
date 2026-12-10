import { describe, expect, it } from 'vitest';
import { formatInr, multiplyAmount, toPaise } from './money';

describe('money', () => {
  it('reads decimal strings into whole paise', () => {
    expect(toPaise('1499.50')).toBe(149950);
    expect(toPaise('0.1')).toBe(10);
    expect(toPaise('7')).toBe(700);
  });

  it('multiplies without floating-point error', () => {
    // 0.1 * 3 is 0.30000000000000004 in floats.
    expect(multiplyAmount('0.10', 3)).toBe('0.30');
    expect(multiplyAmount('499.99', 3)).toBe('1499.97');
  });

  it('formats rupees with Indian grouping', () => {
    expect(formatInr('149950.00')).toBe('₹1,49,950.00');
  });
});
