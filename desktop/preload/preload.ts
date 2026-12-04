import { contextBridge, ipcRenderer } from 'electron';
import { BRIDGE_GLOBAL_NAME } from '../shared/ipc-channels.ts';
import { createBridgeProxy } from './bridge-proxy.ts';

// The only file of the preload layer that touches Electron; the logic is in bridge-proxy.ts.
contextBridge.exposeInMainWorld(BRIDGE_GLOBAL_NAME, createBridgeProxy(ipcRenderer));
