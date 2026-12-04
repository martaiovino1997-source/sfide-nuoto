import { installPlatform } from './platform';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('iphone safari', () => expect(installPlatform(IPHONE, false)).toBe('ios'));
test('ipad', () => expect(installPlatform(IPAD, false)).toBe('ios'));
test('android chrome', () => expect(installPlatform(ANDROID, false)).toBe('android'));
test('desktop', () => expect(installPlatform(DESKTOP, false)).toBe('other'));
test('already installed', () => expect(installPlatform(IPHONE, true)).toBe('installed'));
