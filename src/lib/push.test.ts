import { vi } from 'vitest';
import { enablePush } from './push';

vi.mock('./api', () => ({ api: { savePushSubscription: vi.fn() } }));

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

test('iphone not installed needs install first', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
  expect(await enablePush()).toBe('needs-install');
});

test('unsupported without PushManager', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (X11; Linux x86_64) Chrome/131');
  expect(await enablePush()).toBe('unsupported');
});
