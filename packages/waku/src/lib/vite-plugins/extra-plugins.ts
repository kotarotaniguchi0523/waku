import react from '@vitejs/plugin-react';
import type { Plugin, PluginOption } from 'vite';
import type { Config } from '../../config.js';

const resolvePluginNames = (
  plugins: PluginOption[],
  resolvedPlugins: Plugin[] = [],
): Set<string> | Promise<Set<string>> => {
  const pending = [...plugins];
  const promises: Promise<PluginOption>[] = [];
  while (pending.length) {
    const plugin = pending.pop();
    if (Array.isArray(plugin)) {
      plugin.forEach((item) => pending.push(item));
    } else if (plugin && 'then' in plugin && typeof plugin.then === 'function') {
      promises.push(plugin);
    } else if (plugin && 'name' in plugin) {
      resolvedPlugins.push(plugin);
    }
  }
  return promises.length
    ? Promise.all(promises).then((resolved) => resolvePluginNames(resolved, resolvedPlugins))
    : new Set(resolvedPlugins.map((plugin) => plugin.name));
};

export function resolveExtraPlugins(config: Required<Config>) {
  const plugins = [...(config.vite?.plugins ?? [])];
  const names = resolvePluginNames(plugins);
  const getReactPlugins = (pluginNames: Set<string>) =>
    [...pluginNames].some((name) => name.startsWith('vite:react')) ? [] : [react()];
  if (names instanceof Set) {
    plugins.push(...getReactPlugins(names));
  } else {
    plugins.push(names.then(getReactPlugins));
  }
  return { plugins, names };
}

export function extraPlugins(config: Required<Config>): PluginOption {
  return resolveExtraPlugins(config).plugins;
}
