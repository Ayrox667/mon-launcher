// Dessine le logo et les icônes des applis incluses. À relancer seulement si un dessin change.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const carre = (fond, dedans) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect x="50" y="50" width="412" height="412" rx="94" fill="${fond}"/>${dedans}</svg>`;
const bloc = (x, y, c, s = 36) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${c}"/>`;
const LOGOS = {
  // Le A et le x d'Ayrox : le x fait la barre du A
  '../build/icon': carre('#171b20', '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="#f3f5f6" stroke-width="50" d="M130 370L256 142l126 228"/><path stroke="#f0a03c" stroke-width="30" d="M225 299l62 71M287 299l-62 71"/></g>'),
  office: carre('#285a9e', '<path fill="#f3f5f6" d="M160 122h132l60 60v208H160z"/><path fill="#a9c3e6" d="M292 122l60 60h-60z"/><path stroke="#285a9e" stroke-width="18" d="M194 232h124M194 276h124M194 320h78"/>'),
  studio: carre('#5d3a86', [[312, 128], [276, 164], [312, 164, 1], [348, 164], [240, 200], [276, 200, 1], [312, 200, 1], [204, 236], [240, 236, 1], [276, 236, 1], [168, 272], [204, 272, 1], [240, 272, 1], [276, 200, 1]].map(([x, y]) => bloc(x, y, '#f3f5f6')).join('') + bloc(132, 308, '#f6c453') + bloc(168, 308, '#f6c453') + bloc(132, 344, '#f6c453') + bloc(204, 308, '#f3f5f6') + '<path fill="#f3f5f6" opacity=".45" d="M240 344h140v36H240z"/>'),
  createur: carre('#256b4e', '<path fill="#f3f5f6" d="M124 330h264v54H124z"/><path fill="#9ccdb6" d="M286 230h102v36H286z"/><rect x="152" y="246" width="60" height="84" rx="8" fill="#f6c453"/><circle cx="337" cy="182" r="24" fill="#f6c453"/><path fill="none" stroke="#f3f5f6" stroke-width="14" stroke-linecap="round" stroke-dasharray="2 30" d="M190 212c14-52 62-74 104-46"/>'),
  cartes: carre('#a8482b', '<rect x="196" y="128" width="170" height="216" rx="20" fill="#e2ab98" transform="rotate(10 281 236)"/><rect x="148" y="160" width="176" height="222" rx="20" fill="#f3f5f6"/><path fill="none" stroke="#a8482b" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" d="M196 274l30 32 54-66"/>'),
  tableau: carre('#1f7a80', '<rect x="122" y="138" width="268" height="196" rx="18" fill="#f3f5f6"/><path stroke="#f3f5f6" stroke-width="18" stroke-linecap="round" d="M206 340l-22 48M306 340l22 48"/><rect x="152" y="170" width="72" height="60" rx="8" fill="#f6c453"/><path fill="none" stroke="#1f7a80" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" d="M246 200c40-22 60 10 96-12M156 286c30-34 52 26 84-4s46-4 60 0m0-18l18 18-18 18"/>'),
  montage: carre('#3d4c8f', '<rect x="124" y="148" width="264" height="216" rx="20" fill="#f3f5f6"/><circle cx="192" cy="212" r="26" fill="#f6c453"/><path fill="#a9b4e0" d="M124 330l78-72 56 50 58-70 72 78v28a20 20 0 0 1-20 20H144a20 20 0 0 1-20-20z"/><path fill="none" stroke="#f0693c" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" d="M396 128L300 232M300 176v56h56"/>'),
  minijeux: carre('#b0531f', '<rect x="128" y="128" width="118" height="118" rx="20" fill="#f3f5f6"/><rect x="266" y="128" width="118" height="118" rx="20" fill="#f6c453"/><rect x="128" y="266" width="118" height="118" rx="20" fill="#f3b592"/><rect x="266" y="266" width="118" height="118" rx="20" fill="#f3f5f6"/><circle cx="187" cy="187" r="26" fill="#b0531f"/><path fill="#b0531f" d="M304 296l48 29-48 29z"/>'),
  pdf: carre('#a3283f', '<rect x="206" y="118" width="158" height="204" rx="14" fill="#e29aa7"/><path fill="#f3f5f6" d="M162 172h104l54 54v154a14 14 0 0 1-14 14H162a14 14 0 0 1-14-14V186a14 14 0 0 1 14-14z"/><path fill="#e29aa7" d="M266 172l54 54h-54z"/><path stroke="#a3283f" stroke-width="17" stroke-linecap="round" d="M182 274h104M182 312h104M182 350h62"/>'),
};
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const png = async (svg, size, file) => { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`); await p.screenshot({ path: file, omitBackground: true }); };
  for (const [name, svg] of Object.entries(LOGOS)) {
    if (name.startsWith('..')) { await png(svg, 1024, path.join(__dirname, 'icon.png')); await png(svg.replace('viewBox="0 0 512 512"', 'viewBox="44 44 424 424"'), 256, path.join(__dirname, '../src/icon.png')); } else await png(svg, 256, path.join(__dirname, `../src/icones/${name}.png`));
  }
  await b.close();
})();
