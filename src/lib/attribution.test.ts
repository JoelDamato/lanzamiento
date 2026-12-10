import { beforeEach, afterEach, expect, it, vi } from 'vitest';

beforeEach(() => { vi.resetModules(); sessionStorage.clear(); window.history.replaceState({}, '', '/'); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('captures all seven parameters and preserves them after navigation', async () => {
  const values = { utm_source: 'fb', utm_medium: 'paid_social', utm_campaign: 'Webinar octubre', utm_content: 'video_1', utm_term: 'dueños pymes', fbclid: 'TEST_META_123', adname: 'Anuncio á + B' };
  window.history.replaceState({}, '', '/?' + new URLSearchParams(values));
  const { captureAttribution } = await import('./attribution');
  expect(captureAttribution()).toEqual(values);
  window.history.replaceState({}, '', '/1');
  expect(captureAttribution()).toEqual(values);
  vi.resetModules();
  expect((await import('./attribution')).captureAttribution()).toEqual(values);
});

it('registers with broken storage and ignores malformed values and unexpanded macros', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  window.history.replaceState({}, '', '/1?utm_source=fb&utm_term=%E0%A4%A&utm_campaign=%7B%7Bcampaign.name%7D%7D');
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ token: 'test-token' }) });
  vi.stubGlobal('fetch', fetchMock);
  const { captureLead } = await import('./crm');
  await captureLead({email:'test@example.com',phone:'+12025550118',consent:true},crypto.randomUUID());
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).attribution).toEqual({ utm_source: 'fb' });
});

it('handles missing params and corrupt stored data without breaking registration', async () => {
  sessionStorage.setItem('desafio-attribution-2026-12-17', '{invalid');
  expect((await import('./attribution')).captureAttribution()).toEqual({});
});

it('does not combine a new campaign with stale fields', async () => {
  const { captureAttribution } = await import('./attribution');
  window.history.replaceState({}, '', '/1?utm_source=fb&utm_campaign=old');
  captureAttribution();
  window.history.replaceState({}, '', '/2?utm_source=ig');
  expect(captureAttribution()).toEqual({ utm_source: 'ig' });
});

it('never restores attribution from the October campaign storage', async () => {
 sessionStorage.setItem('webinar-attribution-v1',JSON.stringify({utm_campaign:'october',adname:'old ad'}));
 expect((await import('./attribution')).captureAttribution()).toEqual({});
});
