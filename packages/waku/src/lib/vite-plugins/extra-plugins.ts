import react from '@vitejs/plugin-react';
import type { Plugin, PluginOption } from 'vite';
import type { Config } from '../../config.js';

const resolvePlugins = async (plugin: PluginOption): Promise<Plugin[]> => {
  const resolved = await plugin;
  if (Array.isArray(resolved)) {
    return (await Promise.all(Array.from(resolved, resolvePlugins))).flat();
  }
  return resolved ? [resolved] : [];
};

/** Adds the default React plugin only if no user React plugin is configured. */
export async function extraPlugins(config: Required<Config>): Promise<Plugin[]> {
  const plugins = await resolvePlugins(config.vite?.plugins);
  if (!plugins.some((p) => p.name.startsWith('vite:react'))) {
    plugins.push(...react());
  }
  return plugins;
}
