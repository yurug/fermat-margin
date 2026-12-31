// Tell the relay that something happened, so that it can keep daily totals. No cookie, no identifier.
// Not sent if the browser asks not to be tracked, by a robot, or by a page that is about to change language.
import config from './config.js';

export function count(event) {
  const n = navigator;
  if (n.webdriver || n.globalPrivacyControl || n.doNotTrack === '1' || globalThis.leaving) return;
  fetch(config.relay, { method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true, body: JSON.stringify({ count: event }) }).catch(() => {});
}
