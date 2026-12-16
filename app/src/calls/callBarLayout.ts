/**
 * What the call's controls show (prototype `callScreen`, José 16/12), pure. Hanging up is always
 * its own red button, so it is not here. No «add person»: it has no backend yet, and a button
 * that does nothing is worse than none. No «Teclado» either: Obrix dials no numbers.
 */
export type CallControl = 'speaker' | 'mic' | 'camera' | 'flip' | 'screen' | 'more';
export type MoreOption = 'speaker' | 'message' | 'reactions';

/**
 * A voice call: round buttons with their names. A video call: the floating bar, without names;
 * flipping needs my camera on and not sharing, and sharing needs the call answered.
 */
export function callControls(call: { video: boolean; cameraOn: boolean; active: boolean; sharing: boolean }): CallControl[] {
  if (!call.video) return ['speaker', 'mic', 'more'];
  const flips = call.cameraOn && !call.sharing;
  return ['mic', 'camera', ...(flips ? (['flip'] as const) : []), ...(call.active ? (['screen'] as const) : []), 'more'];
}

/** The rest, in «Más»: the speaker moves here in a video call, where the bar is full. */
export function moreOptions(hasChat: boolean, video: boolean): MoreOption[] {
  return [...(video ? (['speaker'] as const) : []), ...(hasChat ? (['message'] as const) : []), 'reactions'];
}

/** The controls of a group call: no speaker or «Más», it has neither. */
export function groupCallControls(call: { video: boolean; cameraOn: boolean }): CallControl[] {
  return call.video ? ['mic', 'camera', ...(call.cameraOn ? (['flip'] as const) : [])] : ['mic'];
}

/**
 * Which videos a 1:1 video call shows. José 13/11: turning MY camera off hid the other's video too,
 * because one flag said both «video call» and «my camera on». PURE.
 */
export function callVideos(params: { video: boolean; cameraOn: boolean; remote: boolean; local: boolean }): { remote: boolean; local: boolean } {
  return { remote: params.video && params.remote, local: params.video && params.cameraOn && params.local };
}
