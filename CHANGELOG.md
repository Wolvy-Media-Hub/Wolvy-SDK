# Changelog

Two npm packages are released from this repository, each with its own version: `@wolvy/player`
(also served at `https://sdk.wolvy.net/player/<version>/wolvy-player.js`) and
`@wolvy/player-react`. Both follow [Semantic Versioning](https://semver.org/).

## @wolvy/player-react 1.0.2 - 2026-12-09

### Fixed
- `useWolvyPlayer` now connects to an iframe that is rendered after the first render (click to
  load, a modal, a tab), and lets go of one that is removed or replaced. Before, it saw only the
  iframe that was there on the first render, and gave no player and no error otherwise.
- `useWolvyPlayer` also takes the iframe element itself instead of a ref object, for an iframe that
  another component shows on its own (keep it in state with a callback ref).
- When the player answers only after `timeout`, `onReady` now follows the earlier `not_available`
  error, and the player's methods work.

### Security
- `<WolvyPlayer>` no longer passes `is`, or any `on...` prop whose value is not a function, to the
  iframe. With `is`, React 18 and older write props as plain attributes, so an app that spread
  props it does not control into the component could get `onload="..."` script on its page.

### Changed
- Needs `@wolvy/player` 1.0.1 or later.
- The tests run on React 18 as well as React 19.

## @wolvy/player 1.0.1 - 2026-12-09

### Fixed
- A player that answers after `timeout` (a slow network, an iframe with `loading="lazy"`) now
  takes commands. Before, `ready()` and every method kept failing with `not_available` even though
  events arrived. The same holds for a player that sends an error and then becomes ready.
- The `origin` option is compared the way a browser writes an origin, so a trailing slash, a path
  or upper-case letters no longer make every call fail with `not_available`. A value that is not
  an http(s) origin is refused with `invalid_element` when the player is created.
- A message from the player whose id is not one the SDK sent, such as `constructor`, is ignored
  instead of throwing; `off()` with such a name does nothing.

## @wolvy/player-react 1.0.1 - 2026-12-09

### Security
- `<WolvyPlayer>` renders only `https://embed.wolvy.stream/...` URLs (anything else renders
  nothing and calls `onError` with `invalid_element`), and drops props that would replace an
  iframe attribute it sets (`src`, `srcdoc`, `sandbox`, `allow`, `title`...) in any letter case,
  in the browser and in server rendering.

## @wolvy/player 1.0.0 and @wolvy/player-react 1.0.0 - 2026-11-19

First release.
