import { parseArgs as nodeParseArgs } from 'node:util';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function env(...names) {
  for (const name of names) {
    const value = process.env[name];
    if (value !== undefined && value !== '') return value;
  }
  return undefined;
}

export { parseCSV, csvToObjects, escapeHTML } from './csv.js';

export const color = {
  ok: (s) => `\x1b[32m${s}\x1b[0m`,
  error: (s) => `\x1b[31m${s}\x1b[0m`,
  warn: (s) => `\x1b[33m${s}\x1b[0m`,
  info: (s) => `\x1b[36m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};

export function parseArgs(argv) {
  const { values, positionals } = nodeParseArgs({
    args: argv,
    strict: false,
    allowPositionals: true,
    options: {
      mx: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      confirm: { type: 'boolean', default: false },
      to: { type: 'string' },
      para: { type: 'string' },
    },
  });
  return { _: positionals, ...values };
}
