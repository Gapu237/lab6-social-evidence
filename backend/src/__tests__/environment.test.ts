import { describe, expect, it } from 'vitest';
import { serverEnvSchema } from '../config/env.js';
import { syntheticTestEndorsementsEnabled } from '../config/features.js';

describe('local synthetic test feature configuration', () => {
  it('parses the opt-in environment flags without overriding explicit values', () => {
    expect(serverEnvSchema.parse({ NODE_ENV: 'development', ENABLE_SYNTHETIC_TEST_ENDORSEMENTS: 'true' }))
      .toMatchObject({ NODE_ENV: 'development', ENABLE_SYNTHETIC_TEST_ENDORSEMENTS: 'true' });
    expect(serverEnvSchema.parse({ NODE_ENV: 'development', ENABLE_SYNTHETIC_TEST_ENDORSEMENTS: 'false' }).ENABLE_SYNTHETIC_TEST_ENDORSEMENTS).toBe('false');
    expect(serverEnvSchema.safeParse({ NODE_ENV: 'development', ENABLE_SYNTHETIC_TEST_ENDORSEMENTS: 'yes' }).success).toBe(false);
  });

  it('treats a blank optional MongoDB URI as unconfigured for local demo mode', () => {
    expect(serverEnvSchema.parse({ MONGODB_URI: '' }).MONGODB_URI).toBeUndefined();
  });

  it('refuses the server feature outside development', () => {
    const oldNode = process.env.NODE_ENV;
    const oldFlag = process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS;
    try {
      process.env.NODE_ENV = 'production';
      process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS = 'true';
      expect(syntheticTestEndorsementsEnabled()).toBe(false);
      process.env.NODE_ENV = 'development';
      process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS = 'true';
      expect(syntheticTestEndorsementsEnabled()).toBe(true);
    } finally {
      if (oldNode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldNode;
      if (oldFlag === undefined) delete process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS; else process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS = oldFlag;
    }
  });
});
