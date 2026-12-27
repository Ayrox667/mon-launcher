const { contextBridge, ipcRenderer, webUtils } = require('electron');
const call = (name) => (...args) => ipcRenderer.invoke(name, ...args);
contextBridge.exposeInMainWorld('launcher', {
  state: call('state'), play: call('play'), choose: call('choose'), rename: call('rename'),
  remove: call('remove'), folder: call('folder'), install: call('install'),
  apps: call('apps'), addApp: call('addApp'), addSite: call('addSite'), saveGroup: call('saveGroup'), move: call('move'),
  openClaude: call('openClaude'), aiFiles: call('aiFiles'), aiShow: call('aiShow'), aiAsk: call('aiAsk'), aiFilesIn: call('aiFilesIn'),
  aiDrag: (id) => ipcRenderer.send('aiDrag', id),
  aiDrop: (id, files) => ipcRenderer.invoke('aiFilesIn', id, files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
  aiRead: call('aiRead'), aiApply: call('aiApply'), aiGarder: call('aiGarder'), aiRetour: call('aiRetour'), aiCorriger: call('aiCorriger'), aiRecu: call('aiRecu'), aiStop: call('aiStop'), aiUndo: call('aiUndo'),
  setImage: call('setImage'), clearImage: call('clearImage'), setPerso: call('setPerso'), resetPerso: call('resetPerso'), favori: call('favori'),
  sauver: call('sauver'), sauveLire: call('sauveLire'), restaurer: call('restaurer'),
  captures: call('captures'), captureMontrer: call('captureMontrer'), captureJeter: call('captureJeter'), captureImage: call('captureImage'), console: call('console'),
  synchroInstaller: call('synchroInstaller'), synchroServices: call('synchroServices'), synchroActiver: call('synchroActiver'), synchroMaintenant: call('synchroMaintenant'), synchroArreter: call('synchroArreter'), synchroOuvrir: call('synchroOuvrir'),
  espace: call('espace'), ranger: call('ranger'), statut: call('statut'), demarrage: call('demarrage'), projetCreer: call('projetCreer'), projetAjouter: call('projetAjouter'), projetEnlever: call('projetEnlever'), projetTache: call('projetTache'), projetNotes: call('projetNotes'),
  sauveListe: call('sauveListe'), sauveOuvrir: call('sauveOuvrir'), sauveDossier: call('sauveDossier'),
  rapide: () => ipcRenderer.send('rapide'), rapideClose: () => ipcRenderer.send('rapideClose'), rapidePlay: (id) => ipcRenderer.send('rapidePlay', id), download: call('download'), onAvance: (f) => ipcRenderer.on('majAvance', (_e, p) => f(p)),
  majFile: () => ipcRenderer.invoke('majFile'), majDrop: (f) => ipcRenderer.invoke('majFile', webUtils.getPathForFile(f)), majInstall: call('majInstall'),
  icon: call('icon'), shortcut: call('shortcut'), remettre: call('remettre'), ready: () => ipcRenderer.send('ready'),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, u) => cb(u)),
  minimize: () => ipcRenderer.send('minimize'),
  close: () => ipcRenderer.send('close'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
});
