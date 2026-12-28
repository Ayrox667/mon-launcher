// Pont entre les applis incluses et le launcher : dessins partagés et jeux créés.
const { ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const PNG = /^data:image\/png;base64,[\w+/=]+$/;
const name = (v) => String(v).trim().slice(0, 60) || 'Sans nom';

// autorise(event) rend l'appli incluse qui appelle, ou rien
function atelier({ dossier, autorise, publier, montage }) {
  const handle = (channel, fn) => ipcMain.handle(`atelier:${channel}`, async (e, arg) => {
    const qui = autorise(e); if (!qui || (channel in montage && qui !== 'montage')) return { error: 'Action refusée.' };
    try { return await fn(arg); } catch (err) { return { error: `Ça n'a pas marché : ${err.message}` }; }
  });
  handle('images', () => {
    const dir = dossier();
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => {
      try { return [{ ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), date: fs.statSync(path.join(dir, f)).mtimeMs }]; } catch { return []; }
    }).sort((a, b) => b.date - a.date);
  });
  handle('garder', (d) => {
    if (!/^[0-9a-f-]{36}$/.test(d?.id) || !PNG.test(d.src) || d.src.length > 8e6 || !(d.frames >= 1 && d.frames <= 60)) return { error: 'Ce dessin ne peut pas être partagé.' };
    fs.mkdirSync(dossier(), { recursive: true });
    fs.writeFileSync(path.join(dossier(), `${d.id}.json`), JSON.stringify({ id: d.id, name: name(d.name), frames: Math.round(d.frames), fps: Math.min(24, Math.max(1, Number(d.fps) || 8)), src: d.src }));
    return {};
  });
  handle('jeu', (d) => {
    if (!/^[0-9a-f-]{36}$/.test(d?.key) || typeof d.html !== 'string' || !d.html.startsWith('<!doctype html>') || d.html.length > 5e7) return { error: 'Ce jeu ne peut pas être ajouté.' };
    return publier({ key: d.key, name: name(d.name), html: d.html });
  });
  for (const [channel, fn] of Object.entries(montage)) handle(channel, fn); // pour Mon Montage seulement
}
module.exports = { atelier };
