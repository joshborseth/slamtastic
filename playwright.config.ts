/** The game in real browsers (test/browser). `bun run build page` first, then `bun run browser --project chromium`. One map: add `-g medina`.
 *  Without a graphics card the processor draws: on Windows Microsoft's own, which goes the same way through Direct3D and its compiler as a card does. */
import { defineConfig } from '@playwright/test'

const PORT = Number(process.env.PORT ?? 5199), draws = process.platform === 'win32' ? ['--use-gl=angle', '--use-angle=d3d11-warp'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
export default defineConfig({
  testDir: 'test/browser', testMatch: '*.pw.ts', outputDir: 'plays/browser', fullyParallel: true, workers: 1, timeout: 420_000, retries: process.env.CI ? 1 : 0, reporter: 'list', forbidOnly: !!process.env.CI,
  use: { baseURL: `http://127.0.0.1:${PORT}`, viewport: { width: 640, height: 360 } },
  // Every map in Chromium. The other two have a compiler of their own as well, but nobody plays differently there: one map says whether the game runs at all.
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', channel: 'chromium', launchOptions: { args: [...draws, '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--mute-audio'] } } },
    // Firefox has no 3D on Linux without a screen. Where there is none: `xvfb-run -a bun run browser --project firefox`.
    { name: 'firefox', grep: /^.*stormbreak, balanced/, use: { browserName: 'firefox', headless: false, launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } } } },
    { name: 'webkit', grep: /^.*stormbreak, balanced/, use: { browserName: 'webkit' } },
  ],
  webServer: { command: 'bun server/main.ts', url: `http://127.0.0.1:${PORT}/api/me`, env: { PORT: `${PORT}`, SLAM_DB: ':memory:' }, stdout: 'ignore', stderr: 'pipe' },
})
