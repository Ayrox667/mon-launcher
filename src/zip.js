// Lecture et écriture de fichiers .zip, sans dépendance.
let fs; // le fs d'Electron ouvre les .asar comme des dossiers
try { fs = require('original-fs'); } catch { fs = require('fs'); }
const zlib = require('zlib');
const { promisify } = require('util');
const deflate = promisify(zlib.deflateRaw);

const refus = (message) => Object.assign(new Error(message), { clair: true }); // message fait pour l'utilisateur
const ABIME = "Ce fichier est abîmé ou incomplet. Prends-en une autre copie.";

function readAt(fd, position, length) {
  const b = Buffer.alloc(length);
  if (fs.readSync(fd, b, 0, length, position) !== length) throw refus(ABIME);
  return b;
}
// Lit la liste des fichiers, puis seulement ceux dont on a besoin
function openZip(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, tail = readAt(fd, Math.max(0, size - 65557), Math.min(size, 65557));
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0 || end + 22 > tail.length) throw refus(ABIME);
    const length = tail.readUInt32LE(end + 12);
    if (length > size) throw refus(ABIME);
    const list = readAt(fd, tail.readUInt32LE(end + 16), length), entries = [];
    for (let p = 0; p + 46 <= list.length && list.readUInt32LE(p) === 0x02014b50;) {
      const n = list.readUInt16LE(p + 28);
      entries.push({ name: list.toString('utf8', p + 46, p + 46 + n), method: list.readUInt16LE(p + 10), crc: list.readUInt32LE(p + 16),
        packed: list.readUInt32LE(p + 20), size: list.readUInt32LE(p + 24), offset: list.readUInt32LE(p + 42) });
      p += 46 + n + list.readUInt16LE(p + 30) + list.readUInt16LE(p + 32);
    }
    const read = (e) => {
      if (e.packed > size) throw refus(ABIME);
      const head = readAt(fd, e.offset, 30), raw = readAt(fd, e.offset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28), e.packed);
      let data;
      try { data = e.method ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, e.size) }) : raw; } catch { throw refus(ABIME); }
      if (zlib.crc32(data) !== e.crc) throw refus(ABIME);
      return data;
    };
    return { entries, read, close: () => fs.closeSync(fd) };
  } catch (e) { fs.closeSync(fd); throw e; }
}

// Écrit à côté puis renomme : jamais de sauvegarde à moitié faite sous le vrai nom
function createZip(file) {
  const tmp = `${file}.tmp`, fd = fs.openSync(tmp, 'w'), list = [], now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  const put = (b) => { fs.writeSync(fd, b); offset += b.length; };
  return {
    async add(name, data) {
      const packed = /\.(png|jpe?g|mp3|mp4|ogg|webm|zip)$/i.test(name) ? data : await deflate(data), small = packed.length < data.length;
      const body = small ? packed : data, title = Buffer.from(name);
      if (offset + body.length > 3.9e9) throw refus('Il y a trop de choses à sauvegarder (plus de 4 Go). Range les plus gros jeux ailleurs que dans « Mes jeux ».');
      const h = Buffer.alloc(26);
      h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(small ? 8 : 0, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(day, 8);
      h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(title.length, 22);
      const rest = Buffer.alloc(14); rest.writeUInt32LE(offset, 10);
      list.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), h, rest, title]));
      put(Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), h, title])); put(body);
    },
    finish() {
      if (list.length > 65000) throw refus('Il y a trop de fichiers à sauvegarder.');
      const start = offset, end = Buffer.alloc(22);
      for (const e of list) put(e);
      end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(offset - start, 12); end.writeUInt32LE(start, 16);
      put(end); fs.fsyncSync(fd); fs.closeSync(fd); fs.renameSync(tmp, file);
      return offset;
    },
    cancel() { try { fs.closeSync(fd); } catch { /* déjà fermé */ } fs.rmSync(tmp, { force: true }); },
  };
}
module.exports = { openZip, createZip, readAt, refus, ABIME };
