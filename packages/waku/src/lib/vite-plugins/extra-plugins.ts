import react from '@vitejs/plugin-react';
import type { Plugin, PluginOption } from 'vite';
import type { Config } from '../../config.js';

const resolvePluginNames = (
  plugins: PluginOption[],
  names = new Set<string>(),
): Set<string> | Promise<Set<string>> => {
  const pending = [...plugins];
  const promises: Promise<PluginOption>[] = [];
  while (pending.length) {
    const plugin = pending.pop();
    if (Array.isArray(plugin)) {
      for (const item of plugin) {
        pending.push(item);
      }
    } else if (!plugin) {
      continue;
    } else if ('then' in plugin && typeof plugin.then === 'function') {
      promises.push(plugin);
    } else if ('name' in plugin) {
      names.add(plugin.name);
    }
  }
  return promises.length
    ? Promise.all(promises).then((resolved) => resolvePluginNames(resolved, names))
    : names;
};

export function getDefaultPlugins(
  plugins: PluginOption[],
  ourPlugins: (Plugin | Plugin[])[] = [],
): PluginOption[] {
  const names = resolvePluginNames(plugins);
  const selectDefaults = (pluginNames: Set<string>) => {
    const defaults = ourPlugins.filter(
      (plugin) => Array.isArray(plugin) || !pluginNames.has(plugin.name),
    );
    if (![...pluginNames].some((name) => name.startsWith('vite:react'))) {
      defaults.unshift(react());
    }
    return defaults;
  };
  return names instanceof Set ? selectDefaults(names) : [names.then(selectDefaults)];
}

export function extraPlugins(config: Required<Config>): PluginOption {
  const plugins = config.vite?.plugins ?? [];
  return [...plugins, ...getDefaultPlugins(plugins)];
}
