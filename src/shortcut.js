// Raccourcis sur le bureau : un .lnk sur Windows, une mini-appli sur Mac.
const fs = require('fs');
const path = require('path');

const SCHEME = 'mon-launcher';
const ID = /^[0-9a-f-]{36}$/;
const xml = (s) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const quote = (s) => `'${s.replace(/'/g, "'\\''")}'`;
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };

// Les deux formats d'icône acceptent un PNG de 256 px tel quel.
function ico(png) {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); // une seule image ; largeur et hauteur 0 = 256
  head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}
const icns = (png) => Buffer.concat([Buffer.from('icns'), u32(png.length + 16), Buffer.from('ic08'), u32(png.length + 8), png]);

// Un fichier du même nom qui n'est pas notre raccourci n'est jamais remplacé.
function freePath(dir, name, ext, mine) {
  const base = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60) || 'Launcher';
  for (let n = 1; ; n++) {
    const file = path.join(dir, `${base}${n > 1 ? ` ${n}` : ''}${ext}`);
    if (!fs.existsSync(file) || mine(file)) return file;
  }
}

function windows({ desktop, icons, name, id, png, target, shell }) {
  const args = id ? `--play=${id}` : '';
  const file = freePath(desktop, name, '.lnk', (f) => {
    try { const l = shell.readShortcutLink(f); return l.target === target && (l.args || '') === args; } catch { return false; }
  });
  const link = { target, args, cwd: path.dirname(target), description: name };
  if (png) {
    fs.mkdirSync(icons, { recursive: true });
    const key = id || 'launcher';
    for (const f of fs.readdirSync(icons)) if (f.startsWith(key)) fs.rmSync(path.join(icons, f), { force: true });
    link.icon = path.join(icons, `${key}-${Date.now()}.ico`); // nom neuf : Windows garde les anciennes icônes en mémoire
    link.iconIndex = 0;
    fs.writeFileSync(link.icon, ico(png));
  }
  if (!shell.writeShortcutLink(file, 'create', link)) throw new Error("Windows n'a pas voulu créer le raccourci.");
  return file;
}

function mac({ desktop, name, id, png, appPath }) {
  const bundle = `com.game.launcher.raccourci.${id || 'launcher'}`;
  const file = freePath(desktop, name, '.app', (f) => {
    try { return fs.readFileSync(path.join(f, 'Contents/Info.plist'), 'utf8').includes(`<string>${bundle}</string>`); } catch { return false; }
  });
  const url = id ? `${SCHEME}://play/${id}` : `${SCHEME}://open`;
  // Tant que l'appli n'est pas rangée dans Applications, macOS peut la lancer depuis un dossier provisoire.
  const known = appPath && !appPath.includes('/AppTranslocation/') ? `APP=${quote(appPath)}\n[ -d "$APP" ] && exec /usr/bin/open -a "$APP" ${quote(url)}\n` : '';
  const contents = path.join(file, 'Contents');
  fs.rmSync(file, { recursive: true, force: true });
  fs.mkdirSync(path.join(contents, 'MacOS'), { recursive: true });
  fs.mkdirSync(path.join(contents, 'Resources'));
  const keys = { CFBundleExecutable: 'lancer', CFBundleIdentifier: bundle, CFBundleName: name, CFBundlePackageType: 'APPL',
    CFBundleShortVersionString: '1.0', CFBundleVersion: '1', CFBundleInfoDictionaryVersion: '6.0', CFBundleIconFile: 'icone' };
  // LSArchitecturePriority : sans lui, un Mac Apple Silicon peut réclamer Rosetta pour un simple script.
  fs.writeFileSync(path.join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
${Object.entries(keys).map(([k, v]) => `<key>${k}</key><string>${xml(v)}</string>`).join('\n')}
<key>LSUIElement</key><true/>
<key>LSArchitecturePriority</key><array><string>arm64</string><string>x86_64</string></array>
</dict></plist>
`);
  fs.writeFileSync(path.join(contents, 'PkgInfo'), 'APPL????');
  fs.writeFileSync(path.join(contents, 'MacOS/lancer'), `#!/bin/sh\n${known}exec /usr/bin/open ${quote(url)}\n`, { mode: 0o755 });
  if (png) fs.writeFileSync(path.join(contents, 'Resources/icone.icns'), icns(png));
  return file;
}

// Ce que demande un raccourci : un identifiant, ou rien pour ouvrir seulement le launcher.
const fromArgs = (argv) => argv.map((a) => /^--play=(.+)$/.exec(a)?.[1]).find((id) => ID.test(id || '')) || null;
const fromUrl = (url) => { const id = String(url).split('://play/')[1]?.replace(/\/$/, ''); return ID.test(id || '') ? id : null; };

module.exports = { SCHEME, windows, mac, fromArgs, fromUrl };
