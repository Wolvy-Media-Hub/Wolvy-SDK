// @wolvy/player-react on a server (Next.js, Remix, Astro): no window, no document. Importing the
// package and rendering it to HTML must work; the player is created in the browser only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

test('imports and renders to HTML without a browser, from ESM and from CommonJS', async () => {
  assert.equal(typeof globalThis.window, 'undefined');
  const React = require('react');
  const { renderToString } = require('react-dom/server');
  const esm = await import('@wolvy/player-react');
  const cjs = require('@wolvy/player-react');
  const src = 'https://embed.wolvy.stream/a1b2c3d4e5f60718293a/NDI=?vt=abc&x=1';
  for (const { WolvyPlayer } of [esm, cjs]) {
    const html = renderToString(React.createElement(WolvyPlayer, { src, className: 'video', onProgress() {}, sandbox: 'allow-scripts' }));
    assert.match(html, /^<iframe [^>]*><\/iframe>$/);
    // HTML attribute names are case-insensitive (React writes allowFullScreen, referrerPolicy).
    const attributes = Object.fromEntries([...html.matchAll(/ ([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name.toLowerCase(), value]));
    assert.deepEqual(attributes, {
      class: 'video',
      src: 'https://embed.wolvy.stream/a1b2c3d4e5f60718293a/NDI=?vt=abc&amp;x=1',
      title: 'Wolvy video player',
      allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture',
      allowfullscreen: '',
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
  }
});

test('renders nothing on the server for a src that is not an https://embed.wolvy.stream URL', async () => {
  const React = require('react');
  const { renderToString } = require('react-dom/server');
  const esm = await import('@wolvy/player-react');
  const cjs = require('@wolvy/player-react');
  for (const { WolvyPlayer } of [esm, cjs]) {
    for (const src of ['javascript:alert(1)', 'data:text/html,x', 'http://embed.wolvy.stream/a/NDI=', 'https://evil.example/a/NDI=']) {
      assert.equal(renderToString(React.createElement(WolvyPlayer, { src })), '', src);
    }
  }
});

test('on the server too, the attributes the component owns are dropped in any letter case', async () => {
  const React = require('react');
  const { renderToString } = require('react-dom/server');
  const esm = await import('@wolvy/player-react');
  const cjs = require('@wolvy/player-react');
  const src = 'https://embed.wolvy.stream/a1b2c3d4e5f60718293a/NDI=';
  const errors = console.error;
  console.error = () => {}; // React warns about the unknown spellings
  try {
    for (const { WolvyPlayer } of [esm, cjs]) {
      // In HTML the first of two attributes with the same name wins, so a SRC written before the
      // component's src would be the one a browser loads.
      const html = renderToString(
        React.createElement(WolvyPlayer, {
          SRC: 'javascript:alert(1)',
          Src: 'https://evil.example/',
          src,
          srcdoc: '<script>alert(1)</script>',
          SrcDoc: '<script>alert(2)</script>',
          Sandbox: 'allow-scripts',
          ALLOW: 'camera',
          AllowFullscreen: false,
          ReferrerPolicy: 'unsafe-url',
          TITLE: 'Not the player',
          dangerouslySetInnerHTML: { __html: '</iframe><script>alert(3)</script>' },
          className: 'video',
          'data-lesson': '42',
        }),
      );
      assert.match(html, /^<iframe [^>]*><\/iframe>$/);
      assert.doesNotMatch(html, /script|javascript|evil|camera|unsafe-url|Not the player/i);
      const names = [...html.matchAll(/ ([\w-]+)="[^"]*"/g)].map(([, name]) => name.toLowerCase());
      assert.deepEqual(names.sort(), ['allow', 'allowfullscreen', 'class', 'data-lesson', 'referrerpolicy', 'src', 'title']);
    }
  } finally {
    console.error = errors;
  }
});

test('on the server, `is` and on... props that are not functions are dropped: no inline script', async () => {
  const React = require('react');
  const { renderToString } = require('react-dom/server');
  const esm = await import('@wolvy/player-react');
  const cjs = require('@wolvy/player-react');
  const errors = console.error;
  console.error = () => {}; // React warns about string event handlers
  try {
    for (const { WolvyPlayer } of [esm, cjs]) {
      const html = renderToString(
        React.createElement(WolvyPlayer, {
          src: 'https://embed.wolvy.stream/a1b2c3d4e5f60718293a/NDI=',
          is: 'x-frame',
          onload: 'alert(1)',
          onError: 'alert(2)',
          ONMOUSEOVER: 'alert(3)',
          onLoad() {},
        }),
      );
      assert.match(html, /^<iframe [^>]*><\/iframe>$/);
      assert.doesNotMatch(html, /alert|x-frame| is=| on\w+=/i);
    }
  } finally {
    console.error = errors;
  }
});

test('both entries start with the "use client" directive, for React Server Components', async () => {
  const { readFileSync } = await import('node:fs');
  for (const file of ['index.js', 'index.cjs']) {
    const text = readFileSync(require.resolve(`@wolvy/player-react/package.json`).replace('package.json', file), 'utf8');
    assert.ok(text.startsWith("'use client';\n"), file);
  }
});
