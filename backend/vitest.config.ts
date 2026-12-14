import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      BOT_TOKEN: '999999999:TEST_BOT_TOKEN_FOR_VITEST_SUITE',
      BOT_USERNAME: 'MuskMineBot',
      JWT_SECRET: 'test-jwt-secret-for-vitest-at-least-32-chars',
      ADMIN_JWT_SECRET: 'test-admin-jwt-secret-for-vitest-32-chars',
      ADMIN_SETUP_SECRET: 'test-admin-setup-secret-1234',
      FRONTEND_URL: 'https://musk-mine.vercel.app',
    },
  },
});
