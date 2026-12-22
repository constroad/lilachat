import { makeMutable } from 'react-native-reanimated';

/**
 * How far the conversation has glided up with the text in flight (CHAT-MOTION e), in px, on the
 * UI thread: the list's scroll follows it frame by frame (`useScrollConTeclado`). It runs from the
 * tap with the bubble, so neither waits for the JS thread that is busy with the send (José 22/12).
 */
export const sendGlide = makeMutable(0);
