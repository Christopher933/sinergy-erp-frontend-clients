import { isTabletUserAgent } from './tablet-device.util';

describe('isTabletUserAgent', () => {
  const probe = (userAgent: string, maxTouchPoints = 0) => isTabletUserAgent({ userAgent, maxTouchPoints });

  it('detecta iPad clásico y iPadOS (se presenta como Mac con touch)', () => {
    expect(probe('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)', 5)).toBe(true);
    expect(probe('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5)).toBe(true);
  });

  it('detecta tabletas Android (sin "Mobile")', () => {
    expect(probe('Mozilla/5.0 (Linux; Android 13; SM-X700) Chrome/120 Safari/537.36', 10)).toBe(true);
    expect(probe('Mozilla/5.0 (Linux; Android 12; Lenovo TB-X606F) Chrome/120 Safari/537.36', 10)).toBe(true);
  });

  it('no marca computadoras ni teléfonos', () => {
    expect(probe('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36', 10)).toBe(false);
    expect(probe('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0)).toBe(false);
    expect(probe('Mozilla/5.0 (Linux; Android 13; SM-S911B) Chrome/120 Mobile Safari/537.36', 5)).toBe(false);
    expect(probe('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5)).toBe(false);
  });
});
