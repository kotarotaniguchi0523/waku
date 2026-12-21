import { EXTENSIONS, SRC_MIDDLEWARE, SRC_PAGES } from '../constants.js';

export function getManagedServerEntry(srcDir: string) {
  const exts = EXTENSIONS.map((ext) => ext.slice(1)).join(',');
  const globPattern = `/${srcDir}/${SRC_PAGES}/**/*.{${exts}}`;
  const middlewareGlob = [
    `/${srcDir}/${SRC_MIDDLEWARE}/*.{${exts}}`,
    `!/${srcDir}/${SRC_MIDDLEWARE}/*.{test,spec}.{${exts}}`,
  ];
  return `
import { fsRouter } from 'waku';
import adapter from 'waku/adapters/default';

const modules = import.meta.glob(${JSON.stringify(globPattern)}, { base: ${JSON.stringify(`/${srcDir}`)} });

export default adapter(fsRouter(modules), {
  middlewareModules: import.meta.glob(${JSON.stringify(middlewareGlob)}),
});
`;
}

export function getManagedClientEntry() {
  return `
import { StrictMode, createElement } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { unstable_defaultRootOptions as defaultRootOptions } from 'waku/client';
import { Router } from 'waku/router/client';

const rootElement = createElement(StrictMode, null, createElement(Router));

if (globalThis.__WAKU_HYDRATE__) {
  hydrateRoot(document, rootElement, defaultRootOptions);
} else {
  createRoot(document, defaultRootOptions).render(rootElement);
}
`;
}
