import rsc from '@vitejs/plugin-rsc';
import type { Plugin, PluginOption } from 'vite';
import type { Config } from '../../config.js';
import { runPreviewServer } from '../vite-rsc/preview.js';
import { adapterAliasPlugin } from './adapter-alias.js';
import { allowServerPlugin } from './allow-server.js';
import { appEntriesPlugin } from './app-entries.js';
import { buildIdPlugin } from './build-id.js';
import { buildMetadataPlugin } from './build-metadata.js';
import { environmentsPlugin } from './environments.js';
import { extraPlugins } from './extra-plugins.js';
import { fsRouterTypegenPlugin } from './fs-router-typegen.js';
import { htmlShellPlugin } from './html-shell.js';
import { htmlTransformPlugin } from './html-transform.js';
import { patchReactDomPlugin } from './patch-react-dom.js';
import { patchRsdwPlugin } from './patch-rsdw.js';
import { privateDirPlugin } from './private-dir.js';
import { rscDevtoolsPlugin } from './rsc-devtools.js';
import { scanClientPlugin } from './scan-client.js';
import { staticBuildPlugin } from './static-build.js';
import { virtualConfigPlugin } from './virtual-config.js';

const excludeOverriddenPlugins = (plugins: Plugin[], ourPlugins: (Plugin | Plugin[])[]) =>
  ourPlugins.filter(
    (plugin) => Array.isArray(plugin) || !plugins.some((p) => p.name === plugin.name),
  );

/** User plugins replace built-in Waku plugins of the same name. */
export async function combinedPlugins(config: Required<Config>): Promise<PluginOption[]> {
  const ourPlugins = [
    allowServerPlugin(), // apply `allowServer` DCE before "use client" transform
    rsc({
      serverHandler: false,
      keepUseCientProxy: true,
      useBuildAppHook: true,
      clientChunks: (meta) => meta.serverChunk,
    }),
    scanClientPlugin(),
    rscDevtoolsPlugin(),
    buildIdPlugin(),
    environmentsPlugin(config),
    appEntriesPlugin(config),
    virtualConfigPlugin(config),
    adapterAliasPlugin(config),
    patchReactDomPlugin(),
    patchRsdwPlugin(),
    buildMetadataPlugin(config),
    staticBuildPlugin({
      ...config,
      startPreviewServer: () => runPreviewServer(combinedPlugins(config)),
    }),
    privateDirPlugin(config),
    htmlShellPlugin(),
    htmlTransformPlugin(),
    fsRouterTypegenPlugin({ srcDir: config.srcDir }),
  ];
  const plugins = await extraPlugins(config);
  return [plugins, ...excludeOverriddenPlugins(plugins, ourPlugins)];
}
