# Wolvy-SDK

The scripts that customers load on their own pages, served at **sdk.wolvy.net**, and the npm
packages built from them.

| SDK | Address | npm | Docs |
|---|---|---|---|
| Player API (`WolvyPlayer`) | `https://sdk.wolvy.net/player/v1/wolvy-player.js` | [`@wolvy/player`](packages/player/README.md) | https://docs.wolvy.net/player-api/ |
| Player API for React (`<WolvyPlayer>`, `useWolvyPlayer`) | not served | [`@wolvy/player-react`](packages/player-react/README.md) | same |

Licensed under the Apache License 2.0 (`LICENSE`; each npm package carries its own copy). What
changed in each release: [CHANGELOG.md](CHANGELOG.md).

## Addresses

Every SDK has its own folder, and every release two addresses:

| Address | Changes? | Browser cache |
|---|---|---|
| `/player/v1/wolvy-player.js` | Follows the newest 1.x release | 1 hour |
| `/player/1.0.1/wolvy-player.js` | Never | 1 year, immutable |

A page that should stay on one release uses the second form (it also works with
`integrity="sha384-…"`). A breaking change gets a new major: `v2`, and `v1` stays as it was.

For a given version, `wolvy-player.js` in the npm package `@wolvy/player` and the file at
`https://sdk.wolvy.net/player/<version>/wolvy-player.js` are the same bytes. `npm test` checks it.

## Working on the code

| Path | What |
|---|---|
| `src/player/` | The source of the Player API SDK: `wolvy-player.js` and its types, `wolvy-player.d.ts` |
| `packages/player-react/` | The source of `@wolvy/player-react`: `index.js` (an ES module, no JSX) and `index.d.ts` |
| `sdks.json` | Each SDK's current version and files |
| `public/` | Exactly what is served, every version. Written by `npm run release` |
| `packages/player/` | The npm package `@wolvy/player`. Its `wolvy-player.js` and `wolvy-player.d.ts` are copied from `src/player/` by `npm run release` |
| `test/` | `npm test` |

- Never edit `public/`, the copied files in `packages/player/`, or `index.cjs` and `index.d.cts`
  in `packages/player-react/`: `npm run release` writes them, and `npm run check` fails when they
  are out of date.
- A published version never changes. A change to `src/player/wolvy-player.js` needs a new
  version, in the file (`WolvyPlayer.version`) and in `sdks.json`; `npm run release` refuses
  otherwise. `@wolvy/player-react` has its own version, in its `package.json`.
- A new method or event of the Player API goes into `wolvy-player.d.ts` too (`npm test` compares
  the two), and into the player itself, which answers over `postMessage`
  (`type: 'wolvy:player', v: 1`).
- Keep `.js` files plain ASCII (write other characters as `\uXXXX`): they are served without a
  `charset`, so a browser reads them in the encoding of the page that loads them.

## Tests

```sh
npm install     # once: TypeScript 5 and 7, React 19 and React 18, jsdom (Node 22.22 or later)
npm test        # node --test; needs no network
```

| File | What it proves |
|---|---|
| `test/player.test.mjs` | `wolvy-player.js` in jsdom: a player that answers after the timeout, the `origin` option, messages with unexpected ids |
| `test/player-react.test.mjs` | The component and the hook in jsdom against a fake player speaking the postMessage protocol, from the ES module and from the CommonJS file: the iframe attributes and the props that never reach it, ready, all 12 event props, origin and source checks, cleanup, StrictMode, `loading="lazy"`, iframes rendered later |
| `test/player-react-ssr.test.mjs` | Importing and rendering to HTML on a server, with no `window` |
| `test/player-package.test.mjs` | `import` and `require` of `@wolvy/player`; the declaration file names exactly the methods, events and error codes of the class |
| `test/types.test.mjs` | `tsc --noEmit` on the usage examples in `test/types/`, with TypeScript 5 and 7. Lines marked `@ts-expect-error` must fail |
| `test/release.test.mjs` | `npm run check`; the bytes of `/player/1.0.0/`; `npm pack` contents against the served file; tampered copies of the repository fail the check |

`npm test` runs the two React test files a second time on React 18 (`npm run test:react-18`,
with the React 18 installed in the test-only workspace `test/react-18/`, which is never published).
