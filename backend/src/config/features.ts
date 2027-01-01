export const syntheticTestEndorsementsEnabled = () =>
  process.env.NODE_ENV === 'development' && process.env.ENABLE_SYNTHETIC_TEST_ENDORSEMENTS === 'true';
