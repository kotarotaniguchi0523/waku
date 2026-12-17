import { setServerCallback } from '@vitejs/plugin-rsc/browser';
// Layering rule: src/lib must not import src modules outside src/lib.
// Exception: bootstrap must share Minimal's server function runtime.
import { callServerRsc, reloadRsc } from '../../minimal/client-runtime.js';
setServerCallback(callServerRsc);

if (import.meta.hot) {
  import.meta.hot.on('rsc:update', (e) => {
    console.log('[rsc:update]', e);
    reloadRsc();
  });
}

import 'virtual:vite-rsc-waku/client-entry';
