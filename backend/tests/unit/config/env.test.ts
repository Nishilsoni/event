import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../../src/config/env.js';

describe('loadConfig', () => {
  it('reads a valid environment', () => {
    expect(loadConfig({ PORT: '4000' })).toEqual({ port: 4000 });
  });

  it('fails fast, naming the variable, when a required variable is missing', () => {
    expect(() => loadConfig({})).toThrow(/PORT: is required/);
  });

  it.each(['', '   ', 'abc', '0', '65536', '40.5'])('rejects PORT=%j', (port) => {
    expect(() => loadConfig({ PORT: port })).toThrow(/PORT/);
  });
});
