// Lance tous les tools/test-*.mjs, quatre à la fois (33 s à la suite, 15 s ainsi). Un nouveau fichier est pris tout seul.
// Usage : npm test   (ou `node tools/test.mjs worker mass` pour ces fichiers-là seulement)
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const MODES = { alerts: ['freine', 'ancien', 'attente', 'seul', 'filtre', 'accepte', 'coupe', 'appareils'], away: ['absent', 'present', 'pulse', 'cache'] };   // un scénario par processus
const LONG = ['worker', 'alerts', 'away', 'sync'];                           // attendent de vrais délais : lancés d'abord
const only = process.argv.slice(2);
const all = readdirSync(new URL('.', import.meta.url)).map(f => /^test-(.+)\.mjs$/.exec(f)?.[1]).filter(Boolean);
const unknown = only.filter(n => !all.includes(n));
if (unknown.length) { console.error('Test inconnu : ' + unknown.join(', ')); process.exit(2); }
const names = (only.length ? only : all).sort((a, b) => LONG.includes(b) - LONG.includes(a));
const jobs = names.flatMap(n => (MODES[n] || ['']).map(mode => [n, mode]));

const failed = [];
let next = 0;
const run = ([name, mode]) => new Promise((done) => {
  const child = spawn(process.execPath, [fileURLToPath(new URL(`test-${name}.mjs`, import.meta.url)), ...(mode ? [mode] : [])]);
  const label = `test-${name}${mode && ' ' + mode}`, out = [];
  child.stdout.on('data', d => out.push(d));
  child.stderr.on('data', d => out.push(d));
  child.on('close', (code) => {
    console.log(`\n=== ${label}\n${Buffer.concat(out).toString().trim()}`);   // d'un bloc : les sorties ne se mélangent pas
    if (code !== 0) failed.push(label);
    done();
  });
});
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => { while (next < jobs.length) await run(jobs[next++]); }));
console.log(failed.length ? `\n${failed.length} fichier(s) échoué(s) : ${failed.join(', ')}` : `\nTout passe : ${jobs.length} lancements.`);
process.exitCode = failed.length ? 1 : 0;
