// Ouvre la vraie appli fabriquée, une fois : node build/essai.js <chemin de l'exécutable>
const { _electron } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-essai-'));
  const app = await _electron.launch({ executablePath: path.resolve(process.argv[2]), args: [`--user-data-dir=${dir}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], timeout: 90000 });
  const page = await app.firstWindow();
  await page.waitForSelector('.tile', { timeout: 60000 });
  const { version } = await page.evaluate(() => launcher.state());
  await app.close();
  if (version !== require('../package.json').version) throw new Error(`version ${version}`);
  console.log(`OK, le launcher ${version} s'ouvre sur ${process.platform} ${process.arch}`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
