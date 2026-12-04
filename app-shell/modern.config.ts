import { appTools, defineConfig } from '@modern-js/app-tools';
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss';
import { moduleFederationPlugin } from '@module-federation/modern-js-v3';
import { logger } from '@modern-js/utils';
import { Remotes } from './remotes';

const e = (name: string) => {
  logger.error(`[Config Error] Missing environment variable "${name}"`)
  throw new Error(`[Config Error] Missing environment variable "${name}"`);
};

const i = (name: string) => {
  logger.warn(`[Config Warn] Empty environment variable "${name}"`)
  return process.env[name] ?? e(name)
};

const getEntry = (g: 2 | 3 | 4 | 5) => {
  const name = `G${g}_ENTRY`
  const e = process.env[name]
  return e || i(name)
}

const g2entry = getEntry(2);
const g3entry = getEntry(3);
const g4entry = getEntry(4);
const g5entry = getEntry(5);
const pocentry = process.env.POC_ENTRY;
// URL do broker com o token (ex.: ws://localhost:8080?token=unidade1-grupo1). Vazia: o App Shell não conecta.
const brokerUrl = process.env.BROKER_URL ?? "";
// Hash SHA-256 (hex) do PIN do login do shell. Vazio: sem login.
const shellPinSha256 = process.env.SHELL_PIN_SHA256 ?? "";

export default defineConfig({
  source: {
    globalVars: {
      g2entry,
      g3entry,
      g4entry,
      g5entry,
      pocentry,
      brokerUrl,
      shellPinSha256,
      ModuleRemotes: Remotes
    }
  },
  server: {
    port: 80
  },
  performance: {
    // O cache persistente do Rspack fica inconsistente com o Module Federation entre
    // reinícios do dev server ("Element type is invalid ... RouterWrapper").
    buildCache: false
  },
  plugins: [
    appTools(),
    moduleFederationPlugin()
  ],
  builderPlugins: [pluginTailwindcss()],
});
