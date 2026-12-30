import { build } from 'esbuild';
await build({
  entryPoints:['cli/index.ts'], outfile:'dist/cli.js', bundle:true,
  platform:'node', format:'esm', target:'node22', packages:'external',
  banner:{js:'#!/usr/bin/env node'}, sourcemap:false
});
