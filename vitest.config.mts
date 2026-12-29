import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'http://database.test',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
      SUPABASE_SECRET_KEY: 'test-secret-key',
      GEMINI_API_KEY: 'test-gemini-key',
      CRON_SECRET: 'test-cron-secret',
    },
    // next compiles <style jsx>, here react sees the bare attribute and complains about it
    onConsoleLog: (log) => !log.includes('non-boolean attribute'),
    projects: [
      {
        extends: true,
        test: { name: 'logic', include: ['tests/**/*.test.ts'], setupFiles: ['tests/helpers/network.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'ui',
          include: ['tests/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: ['tests/helpers/network.ts', 'tests/helpers/browser.ts'],
        },
      },
    ],
  },
});
