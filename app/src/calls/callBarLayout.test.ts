import { describe, expect, it } from 'vitest';
import { callControls, groupCallControls, moreOptions } from './callBarLayout';

/** The prototype's call (José 16/12): hanging up is apart, so it is in none of these lists. */
describe('callControls', () => {
  it('a voice call: speaker, microphone and more (adding video mid-call needs renegotiating)', () => {
    expect(callControls({ video: false, cameraOn: false, active: true, sharing: false })).toEqual(['speaker', 'mic', 'more']);
  });

  it('a video call: microphone, camera, flip, share the screen and more', () => {
    expect(callControls({ video: true, cameraOn: true, active: true, sharing: false })).toEqual(['mic', 'camera', 'flip', 'screen', 'more']);
  });

  it('nothing to flip with my camera off or sharing; nothing to share until they answer', () => {
    expect(callControls({ video: true, cameraOn: false, active: true, sharing: false })).toEqual(['mic', 'camera', 'screen', 'more']);
    expect(callControls({ video: true, cameraOn: true, active: true, sharing: true })).toEqual(['mic', 'camera', 'screen', 'more']);
    expect(callControls({ video: true, cameraOn: true, active: false, sharing: false })).toEqual(['mic', 'camera', 'flip', 'more']);
  });
});

describe('groupCallControls', () => {
  it('voice has only the microphone; video, the camera and flipping it while it is on', () => {
    expect(groupCallControls({ video: false, cameraOn: false })).toEqual(['mic']);
    expect(groupCallControls({ video: true, cameraOn: true })).toEqual(['mic', 'camera', 'flip']);
    expect(groupCallControls({ video: true, cameraOn: false })).toEqual(['mic', 'camera']);
  });
});

describe('moreOptions', () => {
  it('«Enviar mensaje» only when the call has its chat; winks and stickers always', () => {
    expect(moreOptions(true, false)).toEqual(['message', 'reactions']);
    expect(moreOptions(false, false)).toEqual(['reactions']);
  });

  it('a video call keeps its speaker here: its bar has no room for it', () => {
    expect(moreOptions(true, true)).toEqual(['speaker', 'message', 'reactions']);
  });
});

describe('callVideos (José 13/11: «si apago mi cámara ya no puedo ver la cámara de mi contacto»)', () => {
  it('my camera off hides only my box; the other keeps showing', async () => {
    const { callVideos } = await import('./callBarLayout');
    expect(callVideos({ video: true, cameraOn: false, remote: true, local: true })).toEqual({ remote: true, local: false });
    expect(callVideos({ video: true, cameraOn: true, remote: true, local: true })).toEqual({ remote: true, local: true });
    expect(callVideos({ video: false, cameraOn: true, remote: true, local: true })).toEqual({ remote: false, local: false });
  });
});
