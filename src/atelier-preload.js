const { contextBridge, ipcRenderer } = require('electron');
const call = (name) => (arg) => ipcRenderer.invoke(`atelier:${name}`, arg);
contextBridge.exposeInMainWorld('atelier', { images: call('images'), garder: call('garder'), jeu: call('jeu'),
  captures: call('captures'), capture: call('capture'), recu: call('recu'), copier: call('copier'), jeux: call('jeux'), couverture: call('couverture') });
