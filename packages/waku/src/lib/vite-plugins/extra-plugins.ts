import react from '@vitejs/plugin-react';
import type { Plugin, PluginOption } from 'vite';
import type { Config } from '../../config.js';

export function getDefaultPlugins(
  plugins: PluginOption[],
  ourPlugins: (Plugin | Plugin[])[] = [],
): PluginOption[] {
  const names = new Set<string>();
  const resolveDefaults = (plugins: PluginOption[]): PluginOption[] | Promise<PluginOption[]> => {
    const pending = [...plugins];
    const promises: Promise<PluginOption>[] = [];
    while (pending.length) {
      const plugin = pending.pop();
      if (Array.isArray(plugin)) {
        plugin.forEach((item) => pending.push(item));
      } else if (plugin && 'then' in plugin && typeof plugin.then === 'function') {
        promises.push(plugin);
      } else if (plugin && 'name' in plugin) {
        names.add(plugin.name);
      }
    }
    if (promises.length) {
      return Promise.all(promises).then(resolveDefaults);
    }
    const defaults = ourPlugins.filter(
      (plugin) => Array.isArray(plugin) || !names.has(plugin.name),
    );
    if (![...names].some((name) => name.startsWith('vite:react'))) {
      defaults.unshift(react());
    }
    return defaults;
  };
  const defaults = resolveDefaults(plugins);
  return Array.isArray(defaults) ? defaults : [defaults];
}

export function extraPlugins(config: Required<Config>): PluginOption {
  const plugins = config.vite?.plugins ?? [];
  return [...plugins, ...getDefaultPlugins(plugins)];
}
