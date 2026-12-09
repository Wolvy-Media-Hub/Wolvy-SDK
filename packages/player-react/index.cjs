'use client';
'use strict';
// Generated from index.js by scripts/release.mjs (npm run release). Do not edit.
/*! @wolvy/player-react - https://docs.wolvy.net/player-api/ - Apache-2.0 */
// The source of this package. index.cjs and index.d.cts are generated from index.js and index.d.ts
// by `npm run release` in the repository; edit this file, never index.cjs.
const React = require('react');
const Player = require('@wolvy/player');

// The iframe attributes the Wolvy embed needs (docs.wolvy.net/embedding/). Not overridable, and no
// sandbox: DRM, fullscreen and the domain check do not work in a sandboxed frame.
const ALLOW = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
const REFERRER_POLICY = 'strict-origin-when-cross-origin';

// The host the Wolvy player is served from. <WolvyPlayer> renders only https:// URLs on it: any
// other src (a javascript: or data: URL, which some React versions render with a warning only, or
// another site) would run or show something that is not the player inside the page.
const PLAYER_HOST = 'embed.wolvy.stream';

function isEmbedUrl(src) {
  if (typeof src !== 'string') return false;
  let url;
  try {
    url = new URL(src);
  } catch (e) {
    return false;
  }
  return url.protocol === 'https:' && url.host === PLAYER_HOST;
}

// Player event -> prop. `ready` is not here: onReady follows player.ready(), which also covers a
// player that was already running when this component attached (the ready event is sent only once).
const EVENT_PROPS = [
  ['play', 'onPlay'],
  ['pause', 'onPause'],
  ['ended', 'onEnded'],
  ['seeked', 'onSeeked'],
  ['timeupdate', 'onTimeUpdate'],
  ['progress', 'onProgress'],
  ['volumechange', 'onVolumeChange'],
  ['ratechange', 'onRateChange'],
  ['qualitychange', 'onQualityChange'],
  ['captionschange', 'onCaptionsChange'],
  ['fullscreenchange', 'onFullscreenChange'],
  ['error', 'onError'],
];

// Props of <WolvyPlayer> that are not passed to the iframe as they are, in lower case: the
// component's own props, the attributes it sets itself, and those that would replace the player
// (srcdoc, inner HTML) or break it (sandbox). Compared in lower case because HTML attribute names
// are: `SRC`, `srcdoc` or `Sandbox` would otherwise reach the iframe (React renders unknown
// spellings as they are, and in server-rendered HTML the first of two `src` attributes wins).
// `is` makes React 18 and older treat the iframe as a custom element, which writes every prop,
// `onload="..."` included, as a plain attribute.
const OWN_PROPS = [
  'src',
  'srcdoc',
  'origin',
  'timeout',
  'onready',
  'title',
  'allow',
  'allowfullscreen',
  'referrerpolicy',
  'sandbox',
  'children',
  'dangerouslysetinnerhtml',
  'is',
  'key',
  'ref',
].concat(EVENT_PROPS.map((pair) => pair[1].toLowerCase()));

// Whether a prop of <WolvyPlayer> reaches the iframe. An `on...` prop does only as an event
// handler (a function): as a string it would be an inline script wherever React writes it as an
// attribute.
function isPassedOn(name, value) {
  const lower = name.toLowerCase();
  if (OWN_PROPS.indexOf(lower) !== -1) return false;
  return lower.slice(0, 2) !== 'on' || typeof value === 'function';
}

// The iframe: from a ref object, or the element itself (for an iframe kept in state by a callback
// ref).
function frameOf(target) {
  const frame = target && typeof target === 'object' && 'current' in target ? target.current : target;
  return frame && typeof frame === 'object' ? frame : null;
}

/**
 * Creates a WolvyPlayer for the iframe in `frameRef` (a ref object, or the element itself) once it
 * is mounted, destroys it when the iframe goes or on unmount, and creates a new one when the iframe,
 * `options.src`, `options.origin` or `options.timeout` changes. Returns the player, or null while
 * there is none. Event props in `options` may change on every render.
 */
function useWolvyPlayer(frameRef, options) {
  const settings = options || {};
  const { src, origin, timeout } = settings;
  const handlers = React.useRef(settings);
  const attached = React.useRef({ frame: null, src: undefined });
  const [player, setPlayer] = React.useState(null);
  const [frameChanges, setFrameChanges] = React.useState(0);

  React.useEffect(() => {
    handlers.current = settings;
  });

  React.useEffect(() => {
    const frame = frameOf(frameRef);
    const previous = attached.current;
    attached.current = { frame, src };
    if (!frame) return undefined;
    // No embed URL yet (still loading it, for example): nothing to talk to.
    if (!frame.getAttribute('src')) return undefined;
    let instance = null;
    let stopped = false;
    let reported = false;

    function call(prop, data) {
      const handler = handlers.current[prop];
      if (typeof handler === 'function') handler(data, instance);
    }

    function start() {
      frame.removeEventListener('load', start);
      if (stopped) return;
      try {
        instance = new Player(frame, { origin, timeout });
      } catch (error) {
        // `invalid_element`: the src is not an http(s) URL. Reported, not thrown into React.
        call('onError', { code: (error && error.code) || 'invalid_element' });
        return;
      }
      EVENT_PROPS.forEach(([event, prop]) => {
        instance.on(event, (data) => {
          if (event === 'error') reported = true;
          call(prop, data);
        });
      });
      let readyReported = false;
      const ready = (state) => {
        if (stopped || readyReported) return;
        readyReported = true;
        call('onReady', state);
      };
      // A player that answers after `timeout` (ready() has rejected by then) still sends the ready
      // event, and takes commands from then on.
      instance.on('ready', ready);
      instance.ready().then(
        ready,
        (error) => {
          // An error event before ready also rejects ready(): onError has had that one already.
          if (!stopped && !reported && error && error.code !== 'destroyed') call('onError', { code: error.code });
        },
      );
      setPlayer(instance);
    }

    // Wait for the iframe's next load when the page in it now is not the player to talk to yet:
    // the same iframe got a new src (until the new page loads, the old player is there and would
    // answer), or it is loading="lazy" and has not loaded (the SDK would give up after `timeout`
    // before the viewer scrolls to it). contentDocument is readable only while the iframe still
    // holds its first, empty document; a loaded Wolvy player is on another origin.
    const newSrcSameFrame = previous.frame === frame && previous.src !== src;
    const lazyNotLoaded = frame.getAttribute('loading') === 'lazy' && frame.contentDocument != null;
    if (newSrcSameFrame || lazyNotLoaded) frame.addEventListener('load', start);
    else start();

    return () => {
      stopped = true;
      frame.removeEventListener('load', start);
      if (instance) instance.destroy();
      setPlayer(null);
    };
  }, [frameRef, src, origin, timeout, frameChanges]);

  // A ref object does not tell React when it gets or loses its element. Look after every render,
  // so an iframe rendered later (click to load, a modal, a tab) gets a player, and one that is
  // removed or replaced loses it.
  React.useEffect(() => {
    if (frameOf(frameRef) !== attached.current.frame) setFrameChanges((count) => count + 1);
  });

  return player;
}

/**
 * <WolvyPlayer src={embedUrl} onProgress={...} ref={playerRef} />: the Wolvy embed iframe with the
 * attributes it needs, and a WolvyPlayer connected to it. `ref` receives the player object.
 * A new `src` gets a new iframe, so the old video stops and the browser history is not touched.
 */
const WolvyPlayer = React.forwardRef(function WolvyPlayer(props, ref) {
  const frameRef = React.useRef(null);
  const player = useWolvyPlayer(frameRef, props);
  React.useImperativeHandle(ref, () => player, [player]);

  // A src that is not an https://embed.wolvy.stream URL: render nothing and report
  // `invalid_element` once per src, as for an iframe the player cannot use. An empty src is
  // "not yet" (an iframe without src, no error).
  const refused = Boolean(props.src) && !isEmbedUrl(props.src);
  const reportedSrc = React.useRef(undefined);
  const onError = props.onError;
  React.useEffect(() => {
    if (!refused) {
      reportedSrc.current = undefined;
      return;
    }
    if (reportedSrc.current === props.src) return;
    reportedSrc.current = props.src;
    if (typeof onError === 'function') onError({ code: 'invalid_element' }, null);
  });
  if (refused) return null;

  const attributes = {};
  Object.keys(props).forEach((name) => {
    if (isPassedOn(name, props[name])) attributes[name] = props[name];
  });
  attributes.key = props.src;
  attributes.ref = frameRef;
  attributes.src = props.src || undefined;
  attributes.title = props.title || 'Wolvy video player';
  attributes.allow = ALLOW;
  attributes.allowFullScreen = true;
  attributes.referrerPolicy = REFERRER_POLICY;
  return React.createElement('iframe', attributes);
});

WolvyPlayer.displayName = 'WolvyPlayer';

exports.useWolvyPlayer = useWolvyPlayer;
exports.WolvyPlayer = WolvyPlayer;
