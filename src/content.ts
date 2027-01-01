import { Overlay } from './ui/overlay';
import { client } from './shared/channel';
import { opened } from './shared/opened';
import type { LocalCommand } from './shared/types';

const scope = globalThis as typeof globalThis & { __peekReady?: boolean };
if (!scope.__peekReady) {
  scope.__peekReady = true;
  let overlay: Promise<Overlay> | undefined;
  const start = () =>
    (overlay ??= opened(document)
      .then(() => client.send('settings', null))
      .then((prefs) => new Overlay(client, prefs))
      .catch((error) => {
        overlay = undefined;
        throw error;
      }));
  // If this fails, the next click on Peek tries again and reports any problem.
  start().catch(() => {});
  chrome.runtime.onMessage.addListener((cmd: LocalCommand, sender, respond) => {
    if (sender.id !== chrome.runtime.id || !cmd.action) return false;
    void start()
      .then(async (overlay) => {
        if (cmd.action === 'refresh') overlay.configure(await client.send('settings', null));
        else overlay.command(cmd);
        respond({ ready: true, paused: overlay.isPaused });
      })
      .catch(() => respond(false));
    return true;
  });
}
