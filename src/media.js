// Images (couvertures, logo, fond) et lecture de musique et vidéos.
const { nativeImage, protocol } = require('electron');
const { Readable } = require('stream');
const fs = require('fs');
const path = require('path');

const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg',
  flac: 'audio/flac', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
const ext = (f) => path.extname(f || '').slice(1).toLowerCase();
const mediaExtensions = Object.keys(MIME).filter((e) => !MIME[e].startsWith('image'));
const mediaType = (f) => (mediaExtensions.includes(ext(f)) ? MIME[ext(f)].split('/')[0] : null);

// Les photos sont réduites une fois pour toutes : une image de 12 Mpx prendrait 50 Mo de mémoire.
function saveImage(source, dir, name, max, png) {
  const image = nativeImage.createFromPath(source);
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  const scale = Math.min(1, max / Math.max(width, height));
  const small = scale < 1 ? image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'best' }) : image;
  const file = `${name}.${png ? 'png' : 'jpg'}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), png ? small.toPNG() : small.toJPEG(82));
  return file;
}

// media://image/<fichier> et media://file/<id> ; gère l'avance rapide (en-tête Range).
function serve(resolve) {
  protocol.handle('media', (request) => {
    try {
      const url = new URL(request.url);
      const file = resolve(url.hostname, decodeURIComponent(url.pathname.slice(1)));
      if (!file) return new Response(null, { status: 404 });
      const size = fs.statSync(file).size;
      const headers = { 'content-type': MIME[ext(file)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') || '');
      const start = range ? Number(range[1]) : 0;
      const end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (range && start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
      if (range) headers['content-range'] = `bytes ${start}-${end}/${size}`;
      headers['content-length'] = String(Math.max(0, end - start + 1));
      const body = size ? Readable.toWeb(fs.createReadStream(file, { start, end })) : null;
      return new Response(body, { status: range ? 206 : 200, headers });
    } catch { return new Response(null, { status: 404 }); }
  });
}
module.exports = { mediaExtensions, mediaType, saveImage, serve };
