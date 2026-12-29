// Bundles and runs one of the print builds: node print/build.mjs nightfall|sunrise
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const name = process.argv[2];
const out = resolve(`node_modules/.cache/print-${name}.mjs`);
await build({ entryPoints: [`print/${name}.ts`], bundle: true, platform: 'node', format: 'esm', external: ['manifold-3d'], outfile: out, logLevel: 'warning' });
await import(pathToFileURL(out).href);
