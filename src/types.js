// Les langages reconnus. Pour en ajouter un : une entrée ici suffit.
const fs = require('fs');
const path = require('path');
const win = process.platform === 'win32';
const mac = process.platform === 'darwin';

const TYPES = {
  python: { label: 'Python', ext: ['py', 'pyw'], url: 'https://www.python.org/downloads/',
    commands: win ? ['pyw', 'pythonw', 'py', 'python'] : ['python3', 'python'], args: (f) => [f] },
  java: { label: 'Java', ext: ['jar'], url: 'https://adoptium.net/',
    commands: win ? ['javaw', 'java'] : ['java'], args: (f) => ['-jar', f] },
  love: { label: 'Lua (LÖVE)', ext: ['love', 'lua'], url: 'https://love2d.org/',
    commands: ['love'], args: (f) => [/\.lua$/i.test(f) ? path.dirname(f) : f] },
  node: { label: 'JavaScript (Node)', ext: ['js', 'mjs', 'cjs'], url: 'https://nodejs.org/',
    commands: ['node'], args: (f) => [f] },
  ruby: { label: 'Ruby', ext: ['rb'], url: 'https://www.ruby-lang.org/fr/downloads/',
    commands: win ? ['rubyw', 'ruby'] : ['ruby'], args: (f) => [f] },
  web: { label: 'HTML / JavaScript', ext: ['html', 'htm'] },
  native: { label: win ? 'Windows' : mac ? 'Mac' : 'Linux',
    ext: win ? ['exe', 'bat', 'cmd', 'lnk', 'url'] : mac ? ['app', 'command', 'sh', ''] : ['sh', 'appimage', 'x86_64', ''] },
};
const extensions = Object.values(TYPES).flatMap((t) => t.ext).filter(Boolean);

function detect(file) {
  const ext = path.extname(file).slice(1).toLowerCase();
  return Object.keys(TYPES).find((k) => TYPES[k].ext.includes(ext)) || null;
}

// Une appli ouverte depuis le Finder ne reçoit pas le PATH du terminal, d'où les dossiers en plus.
function searchDirs() {
  const env = (process.env.PATH || process.env.Path || '').split(path.delimiter);
  if (win) return [...env, path.join(process.env.ProgramFiles || 'C:\\Program Files', 'LOVE')];
  if (mac) return ['/opt/homebrew/bin', '/opt/homebrew/opt/openjdk/bin', '/usr/local/bin',
    '/Library/Frameworks/Python.framework/Versions/Current/bin', '/Applications/love.app/Contents/MacOS', ...env];
  return env;
}
function findCommand(type) {
  for (const name of TYPES[type].commands) {
    for (const dir of searchDirs().filter(Boolean)) {
      const file = path.join(dir, win ? `${name}.exe` : name);
      try { fs.accessSync(file, fs.constants.X_OK); return file; } catch { /* dossier suivant */ }
    }
  }
  return null;
}

// « index.html » ou « main.py » ne disent rien : on prend alors le nom du dossier.
function guessName(file) {
  const base = path.basename(file, path.extname(file));
  return /^(index|main|game|jeu|app|start|run)$/i.test(base) ? path.basename(path.dirname(file)) || base : base;
}

module.exports = { TYPES, extensions, detect, findCommand, guessName };
