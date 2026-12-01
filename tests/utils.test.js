import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV, csvToObjects, escapeHTML, parseArgs } from '../src/utils.js';

describe('parseCSV & csvToObjects', () => {
  it('parses comma-delimited CSV with BOM and CRLF', () => {
    const csv = '\uFEFFname,email\r\nAna,ana@example.com\r\nJoão,joao@example.com\r\n';
    assert.deepEqual(csvToObjects(csv), [
      { name: 'Ana', email: 'ana@example.com' },
      { name: 'João', email: 'joao@example.com' },
    ]);
  });

  it('auto-detects semicolon delimiter and handles quoted fields/escaped quotes', () => {
    const csv = 'nome;email;excluir\n"Ana ""B.""";ana@x.com;"a@x.com;b@x.com"\n';
    assert.deepEqual(csvToObjects(csv), [
      { nome: 'Ana "B."', email: 'ana@x.com', excluir: 'a@x.com;b@x.com' },
    ]);
  });

  it('returns empty array when CSV has only header or is empty', () => {
    assert.deepEqual(csvToObjects('name,email\n'), []);
    assert.deepEqual(parseCSV('   \n  \n'), []);
  });
});

describe('escapeHTML', () => {
  it('escapes &, <, >, ", and single quotes', () => {
    assert.equal(
      escapeHTML(`<script>"a" & 'b'</script>`),
      '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;'
    );
  });
});

describe('parseArgs', () => {
  it('does not consume positional command after boolean flags', () => {
    const args = parseArgs(['--force', 'draw']);
    assert.deepEqual(args._, ['draw']);
    assert.equal(args.force, true);
  });

  it('parses command before boolean and string flags', () => {
    const args = parseArgs(['test', '--to', 'user@example.com', '--mx']);
    assert.deepEqual(args._, ['test']);
    assert.equal(args.to, 'user@example.com');
    assert.equal(args.mx, true);
  });
});
