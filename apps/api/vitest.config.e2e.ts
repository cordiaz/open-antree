import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Environment variables win over .env, so tests never use a real
    // WhatsApp provider configured there (suites that need one inject a fake).
    // Suites share one client IP; rate-limit.e2e-spec.ts sets its own limits.
    env: {
      WHATSAPP_DRIVER: 'off',
      TICKET_RATE_LIMIT: '10000',
      LOGIN_RATE_LIMIT: '10000',
      MAX_ACTIVE_TICKETS_PER_PHONE: '0',
      WHATSAPP_BUSINESS_PHONE: '6281299990000',
    },
  },
});
