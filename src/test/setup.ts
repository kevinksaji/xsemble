process.env.SKIP_ENV_VALIDATION ??= "true";
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
// Env validation (and so its defaults) is skipped in tests; keep test output free of logs.
process.env.LOG_LEVEL ??= "silent";
