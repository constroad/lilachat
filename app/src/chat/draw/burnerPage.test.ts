import { describe, expect, it } from 'vitest';
import { BURNER_HTML, burnerMessageOf, loadCall, paintCall, savedTypeOf } from './burnerPage';

/** The page that paints the lines into the real photo on the APK, inside a hidden WebView (José 17/12). */
describe('burnerPage', () => {
  it('reads what the page says, and nothing else', () => {
    expect(burnerMessageOf('{"type":"size","width":4000,"height":3000}')).toEqual({ type: 'size', width: 4000, height: 3000 });
    expect(burnerMessageOf('{"type":"done","data":"data:image/jpeg;base64,QUJD"}')).toEqual({ type: 'done', base64: 'QUJD' });
    expect(burnerMessageOf('{"type":"failed","reason":"decode"}')).toEqual({ type: 'failed', reason: 'decode' });
    expect(burnerMessageOf('{"type":"size","width":0,"height":3}')).toBeNull();
    expect(burnerMessageOf('{"type":"done","data":"text/plain"}')).toBeNull();
    expect(burnerMessageOf('not json')).toBeNull();
  });
  it('a PNG stays PNG; anything else goes as JPEG', () => {
    expect(savedTypeOf('image/png')).toBe('image/png');
    expect(savedTypeOf('image/webp')).toBe('image/jpeg');
    expect(savedTypeOf(undefined)).toBe('image/jpeg');
  });
  it('the calls carry their data as JSON, never pasted into the code', () => {
    expect(loadCall('image/jpeg', 'QUJD')).toBe('window.loadPhoto("data:image/jpeg;base64,QUJD");true;');
    const plan = { source: { originX: 1, originY: 2, width: 3, height: 4 }, strokes: [{ color: '"', width: 5, points: [] }] };
    expect(paintCall(plan, 'image/jpeg')).toBe(`window.paintPhoto(${JSON.stringify(plan)},"image/jpeg");true;`);
  });
  it('the page answers each step to the app', () => {
    expect(BURNER_HTML).toContain('ReactNativeWebView.postMessage');
    expect(BURNER_HTML).toContain('window.loadPhoto');
    expect(BURNER_HTML).toContain('window.paintPhoto');
  });
});
