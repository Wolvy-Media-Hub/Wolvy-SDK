// @wolvy/player (wolvy-player.js) in a browser page (jsdom), against a fake player window that
// records what the SDK posts and answers only when a test tells it to. No network.
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const PLAYER_ORIGIN = 'https://embed.wolvy.stream';
const EMBED = `${PLAYER_ORIGIN}/a1b2c3d4e5f60718293a/NDI=`;
const STATE = { currentTime: 0, duration: 600, paused: true, muted: false, volume: 1, playbackRate: 1 };

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://school.example/lessons/42' });
const { window } = dom;
globalThis.window = window;
const WolvyPlayer = require('@wolvy/player');
after(() => window.close());

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function outcome(promise, ms = 30) {
  return Promise.race([
    promise.then(
      (value) => ({ state: 'resolved', value }),
      (error) => ({ state: 'rejected', code: error.code }),
    ),
    sleep(ms).then(() => ({ state: 'pending' })),
  ]);
}

// An iframe whose window records every message. Nothing is answered unless a test does it.
function frame(src = EMBED) {
  const element = window.document.createElement('iframe');
  element.setAttribute('src', src);
  window.document.body.appendChild(element);
  const win = element.contentWindow;
  const received = [];
  win.postMessage = (message, targetOrigin) => received.push({ message: JSON.parse(JSON.stringify(message)), targetOrigin });
  const send = (data, origin = PLAYER_ORIGIN) =>
    window.dispatchEvent(new window.MessageEvent('message', { data: { type: 'wolvy:player', v: 1, ...data }, origin, source: win }));
  return {
    element,
    received,
    send,
    requests: (method) => received.filter((entry) => entry.message.method === method),
    answer: (method, value) => {
      for (const { message } of received.filter((entry) => entry.message.method === method)) send({ id: message.id, ok: true, value });
    },
  };
}

describe('a player that answers after the timeout', () => {
  it('ready() and every method work once it answers', async () => {
    const f = frame();
    const player = new WolvyPlayer(f.element, { timeout: 20 });
    await sleep(40);
    assert.deepEqual(await outcome(player.ready()), { state: 'rejected', code: 'not_available' });
    assert.deepEqual(await outcome(player.play()), { state: 'rejected', code: 'not_available' });

    const heard = [];
    player.on('ready', (state) => heard.push(state));
    f.send({ event: 'ready', data: STATE });
    assert.deepEqual(heard, [STATE]);
    assert.deepEqual(await outcome(player.ready()), { state: 'resolved', value: STATE });

    const playing = player.play();
    await sleep(0);
    assert.equal(f.requests('play').length, 1);
    f.answer('play', true);
    assert.deepEqual(await outcome(playing), { state: 'resolved', value: true });
    player.destroy();
    f.element.remove();
  });

  it('also when the answer is a reply to a ping', async () => {
    const f = frame();
    const player = new WolvyPlayer(f.element, { timeout: 20 });
    await sleep(40);
    assert.equal((await outcome(player.ready())).code, 'not_available');
    f.element.dispatchEvent(new window.Event('load'));
    f.answer('ping', STATE);
    await sleep(0); // the reply settles the ping's promise first
    assert.deepEqual(await outcome(player.ready()), { state: 'resolved', value: STATE });
    player.destroy();
    f.element.remove();
  });

  it('after an error before ready, a later ready also makes the methods work', async () => {
    const f = frame();
    const player = new WolvyPlayer(f.element, { timeout: 1000 });
    f.send({ event: 'error', data: { code: 'network_error' } });
    assert.deepEqual(await outcome(player.ready()), { state: 'rejected', code: 'network_error' });
    f.send({ event: 'ready', data: STATE });
    assert.equal((await outcome(player.ready())).state, 'resolved');
    player.destroy();
    f.element.remove();
  });

  it('destroy() after the timeout: the methods reject with destroyed', async () => {
    const f = frame();
    const player = new WolvyPlayer(f.element, { timeout: 10 });
    await sleep(30);
    player.destroy();
    assert.deepEqual(await outcome(player.ready()), { state: 'rejected', code: 'destroyed' });
    assert.deepEqual(await outcome(player.pause()), { state: 'rejected', code: 'destroyed' });
    f.send({ event: 'ready', data: STATE });
    assert.deepEqual(await outcome(player.pause()), { state: 'rejected', code: 'destroyed' });
    f.element.remove();
  });
});

describe('the origin option', () => {
  for (const typed of ['https://embed.wolvy.stream/', 'https://EMBED.Wolvy.Stream', 'https://embed.wolvy.stream:443', 'https://embed.wolvy.stream/some/path']) {
    it(`"${typed}" is the origin https://embed.wolvy.stream`, async () => {
      const f = frame();
      const player = new WolvyPlayer(f.element, { origin: typed, timeout: 1000 });
      const [ping] = f.requests('ping');
      assert.equal(ping.targetOrigin, PLAYER_ORIGIN);
      f.answer('ping', STATE);
      assert.equal((await outcome(player.ready())).state, 'resolved');
      player.destroy();
      f.element.remove();
    });
  }

  it('a value that is not an http(s) origin is refused by the constructor', () => {
    const f = frame();
    for (const origin of ['embed.wolvy.stream', 'javascript:alert(1)', 'ftp://embed.wolvy.stream', 'not a url']) {
      assert.throws(() => new WolvyPlayer(f.element, { origin }), { name: 'WolvyPlayerError', code: 'invalid_element' }, origin);
    }
    f.element.remove();
  });
});

describe('messages with odd ids or names', () => {
  it('a reply whose id is an Object.prototype name is ignored, not thrown', async () => {
    const f = frame();
    const player = new WolvyPlayer(f.element, { timeout: 1000 });
    for (const id of ['constructor', '__proto__', 'hasOwnProperty', 'toString']) {
      assert.doesNotThrow(() =>
        player._receive({ source: f.element.contentWindow, origin: PLAYER_ORIGIN, data: { type: 'wolvy:player', v: 1, id, ok: true, value: 1 } }),
      );
    }
    f.answer('ping', STATE);
    assert.equal((await outcome(player.ready())).state, 'resolved');
    player.destroy();
    f.element.remove();
  });

  it('off() with an Object.prototype name does nothing', () => {
    const f = frame();
    const player = new WolvyPlayer(f.element, { timeout: 1000 });
    assert.doesNotThrow(() => player.off('constructor', () => {}));
    assert.doesNotThrow(() => player.off('__proto__'));
    player.destroy();
    f.element.remove();
  });
});
