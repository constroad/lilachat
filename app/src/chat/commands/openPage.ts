import { Linking } from 'react-native';

/** A page of an app, outside Obrix like every link. False when the phone could not open it: its card stays with the link. */
export async function openPage(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch (error) {
    console.warn('[quick actions] could not open the page:', error instanceof Error ? error.message : error);
    return false;
  }
}
