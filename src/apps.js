// Liste les applis installées. Sous Windows on garde le raccourci tel quel, avec ses options
// (Discord en a besoin), alors que la fenêtre « Ouvrir » les ferait perdre.
const fs = require('fs/promises');
const path = require('path');

function sources(app) {
  const home = app.getPath('home');
  if (process.platform === 'win32') {
    const menu = 'Microsoft\\Windows\\Start Menu\\Programs';
    return { ext: ['.lnk', '.url'], dirs: [
      path.join(process.env.ProgramData || 'C:\\ProgramData', menu), path.join(app.getPath('appData'), menu),
      app.getPath('desktop'), path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop')] };
  }
  if (process.platform === 'darwin') {
    return { ext: ['.app'], dirs: ['/Applications', '/System/Applications', path.join(home, 'Applications')] };
  }
  return { ext: ['.appimage', '.sh'], dirs: [path.join(home, 'Applications')] };
}

async function scan({ dirs, ext }) {
  const found = new Map();
  async function walk(dir, depth) {
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const file = path.join(dir, entry.name);
      const e = path.extname(entry.name).toLowerCase();
      if (ext.includes(e)) {
        const name = path.basename(entry.name, path.extname(entry.name));
        if (!/uninstall|désinstall/i.test(name) && !found.has(name.toLowerCase())) found.set(name.toLowerCase(), { name, path: file });
      } else if (entry.isDirectory() && depth < 3) await walk(file, depth + 1);
    }
  }
  for (const dir of dirs) await walk(dir, 0);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
module.exports = { sources, scan };
