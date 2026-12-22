import react from '@vitejs/plugin-react';
import type { PluginOption } from 'vite';
import type { Config } from '../../config.js';

const hasReactPlugin = (plugin: PluginOption): boolean => {
  if (Array.isArray(plugin)) {
    return plugin.some(hasReactPlugin);
  }
  return !!plugin && 'name' in plugin && plugin.name.startsWith('vite:react');
};

export function extraPlugins(config: Required<Config>): PluginOption {
  const plugins = [...(config.vite?.plugins ?? [])];
  // add react plugin automatically if users didn't include it on their own (e.g. swc, oxc, babel react compiler)
  if (!plugins.some(hasReactPlugin)) {
    plugins.push(react());
  }
  return plugins;
}
