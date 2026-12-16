// Снимки экранов «до и после» для правок вида (не проверки): npx playwright test -c tests/shots/shots.config.js.
// В GitHub Actions — .github/workflows/shots.yml, снимки выкладываются артефактом «shots».
import { fileURLToPath } from 'node:url';
import base from '../../playwright.config.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
export default { ...base, testDir: '.', outputDir: root + 'shots-results', reporter: [['list']], retries: 0, webServer: base.webServer && { ...base.webServer, cwd: root } };
