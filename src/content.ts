import { Overlay } from './ui/overlay';
import { client } from './shared/channel';
import type { LocalCommand } from './shared/types';

const scope = globalThis as typeof globalThis & { __peekReady?: boolean };
if (!scope.__peekReady) {
  scope.__peekReady = true;
  const ready = client.send('settings', null).then((prefs) => new Overlay(client, prefs));
  chrome.runtime.onMessage.addListener((cmd: LocalCommand, sender, respond) => {
    if (sender.id !== chrome.runtime.id || !cmd.action) return false;
    void ready
      .then(async (overlay) => {
        if (cmd.action === 'refresh') overlay.configure(await client.send('settings', null));
        else overlay.command(cmd);
        respond({ ready: true, paused: overlay.isPaused });
      })
      .catch(() => respond(false));
    return true;
  });
}
