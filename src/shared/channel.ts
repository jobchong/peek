import type { Client, RequestMap } from './types';

export const client: Client = {
  async send<K extends keyof RequestMap>(op: K, input: RequestMap[K][0]) {
    const result = await chrome.runtime.sendMessage({ op, input });
    if (!result?.ok)
      throw new Error(result?.error || 'Peek lost its connection. Refresh the page and try again.');
    return result.value;
  },
};
