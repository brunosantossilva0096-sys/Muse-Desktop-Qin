'use strict';
// Native transport only: browser login may require external identity providers.
function allowedNativeDestination(value, transport) {
  try {
    const u = new URL(value);
    if (u.username || u.password || u.port || u.hash) return false;
    if (transport === 'https') return u.protocol === 'https:' && u.hostname === 'muse.ai' && ['/api/session','/api/hatch/token'].includes(u.pathname) && !u.search;
    return transport === 'wss' && u.protocol === 'wss:' && u.hostname === 'hatch.metaaivm.com' && u.pathname === '/v1/noise';
  } catch { return false; }
}
module.exports = { allowedNativeDestination };
