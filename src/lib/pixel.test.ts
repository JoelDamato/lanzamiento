import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {isQualified,isMetaQualified} from './qualification';
beforeEach(()=>{vi.resetModules();sessionStorage.clear();const storage=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)});window.fbq=vi.fn();vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true}));});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();delete window.fbq;});
it('keeps high-revenue leads commercially qualified but excludes optimization before and after thanks-page reload',async()=>{
 const revenue='Más de 500.000 USD al mes';
 expect(isQualified(revenue)).toBe(true);expect(isMetaQualified(revenue)).toBe(false);
 let pixel=await import('./pixel');pixel.trackFormSubmitted(true,undefined,isMetaQualified(revenue));
 vi.resetModules();pixel=await import('./pixel');pixel.trackWhatsappClick(true);
 const names=vi.mocked(window.fbq!).mock.calls.filter(c=>c[0]==='track').map(c=>c[1]);
 expect(names).toEqual(['Subscribe','CompleteRegistration']);
 expect(vi.mocked(fetch).mock.calls.map(c=>JSON.parse(String(c[1]?.body)).event_name)).not.toContain('SubmitApplication');
});
it('retains optimization events for the approved revenue range',async()=>{
 const pixel=await import('./pixel');pixel.trackFormSubmitted(true,undefined,isMetaQualified('Entre 30.000 y 50.000 USD al mes'));pixel.trackWhatsappClick(true);
 expect(vi.mocked(window.fbq!).mock.calls.filter(c=>c[0]==='track').map(c=>c[1])).toEqual(['Subscribe','Lead','CompleteRegistration','SubmitApplication']);
});
