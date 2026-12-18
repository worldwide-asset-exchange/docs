import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4318';
export default defineConfig({
    testDir: './tests',
    outputDir: '.cache/playwright',
    forbidOnly: !!process.env.CI,
    use: { baseURL, trace: 'retain-on-failure' },
    webServer: {
        command: 'npm run preview -- --host 127.0.0.1 --port 4318 --strictPort',
        url: baseURL,
    },
});
