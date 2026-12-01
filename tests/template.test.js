import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSubject, buildText, buildHTML } from '../src/template.js';

describe('template', () => {
  const ctx = {
    name: 'Ana',
    friend: 'João <script>alert(1)</script>',
    event: 'Amigo Oração',
    revealDate: '20/12',
    revealClock: '19h',
    verse: 'Orai uns pelos outros',
    logoUrl: 'https://example.com/logo.png',
  };

  it('builds subject, text, and escaped HTML', () => {
    assert.match(buildSubject(ctx), /Ana, chegou o resultado do Amigo Oração/);
    const text = buildText(ctx);
    assert.match(text, />>> João <script>alert\(1\)<\/script> <<</);
    assert.match(text, /20\/12 às 19h/);
    assert.match(text, /"Orai uns pelos outros"/);

    const html = buildHTML(ctx);
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('https://example.com/logo.png'));
  });

  it('omits optional blocks when empty', () => {
    const html = buildHTML({ name: 'Ana', friend: 'João', event: 'Ev' });
    assert.ok(!html.includes('<img '));
    assert.ok(!html.includes('Guarde segredo!'));
  });
});
