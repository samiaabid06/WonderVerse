import { defineConfig } from '@playwright/test';
import { randomBytes } from 'node:crypto';
// Passwords are made fresh for every run and passed to the tests through the environment.
process.env.E2E_PASS ||= randomBytes(9).toString('hex');
process.env.E2E_DB ||= `test-results/e2e-${Date.now()}.db`;
export default defineConfig({
  testDir: 'e2e', timeout: 180000, expect: { timeout: 30000 }, workers: 1, retries: 0, reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:3199', actionTimeout: 30000, screenshot: 'only-on-failure', trace: 'retain-on-failure', reducedMotion: 'reduce', contextOptions: { reducedMotion: 'reduce' }, launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } },
  projects: [{ name: 'desktop', use: { viewport: { width: 1100, height: 680 } } }, { name: 'phone', testMatch: /phone/, use: { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true } }].map(p => p.name === 'desktop' ? { ...p, testIgnore: /phone/ } : p),
  webServer: { command: 'npm start', url: 'http://localhost:3199/api/health', reuseExistingServer: false, env: { PORT: '3199', DB_FILE: process.env.E2E_DB, ADMIN_EMAIL: 'admin@test.example', ADMIN_PASSWORD: process.env.E2E_PASS } }
});
