const { contextBridge, ipcRenderer } = require('electron');
const call = (name) => (arg) => ipcRenderer.invoke(`atelier:${name}`, arg);
contextBridge.exposeInMainWorld('atelier', { images: call('images'), garder: call('garder'), jeu: call('jeu') });
