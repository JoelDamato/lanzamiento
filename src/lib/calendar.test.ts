import { expect, test } from 'vitest';
import { buildGoogleCalendarUrl } from './calendar';
test('calendar represents November 26 at 19:00 Argentina with the configured duration', () => {
 const url=new URL(buildGoogleCalendarUrl());
 expect(url.searchParams.get('dates')).toBe('20261126T220000Z/20261126T233000Z');
 expect(url.searchParams.get('ctz')).toBe('America/Argentina/Buenos_Aires');
});
