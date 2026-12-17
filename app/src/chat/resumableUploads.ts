import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, FileMode } from 'expo-file-system';
import { UPLOAD_TIMEOUT_MS, xhrTransport, type ResumeStore, type UploadRange, type UploadTransport, type XhrLike } from '@lilachat/shared';
import { bytesSentByPhone } from './progresoDeSubida';

/**
 * The phone's side of the resumable upload (José 30/11): one piece of the file
 * read from disk at a time (never the whole video in memory), sent by XHR, and
 * the address of each unfinished upload kept on disk, so a file resumes where
 * it stopped even after the app was closed.
 */
const STORE_KEY = 'lilachat-subidas-reanudables';

/** The bytes of one piece; React Native sends them natively from the XHR. */
function readPiece(uri: string, range: UploadRange): Uint8Array {
  const handle = new File(uri).open(FileMode.ReadOnly);
  try {
    handle.offset = range.start;
    return handle.readBytes(range.end - range.start);
  } finally {
    handle.close();
  }
}

/** The transport for one file on disk. */
export function phoneTransport(uri: string): UploadTransport {
  const send = xhrTransport({ create: () => new XMLHttpRequest() as unknown as XhrLike, readChunk: (range) => readPiece(uri, range), timeoutMs: UPLOAD_TIMEOUT_MS });
  return (request, onSent, stop) => send(request, (reported) => onSent(bytesSentByPhone(reported, request.range ? request.range.end - request.range.start : 0)), stop);
}

/** The real size on disk: tus needs the exact length, and a picker can report another. */
export function sizeOnDisk(uri: string, reported: number): number {
  try {
    const size = new File(uri).size;
    return size && size > 0 ? size : reported;
  } catch {
    return reported;
  }
}

async function readAddresses(): Promise<Record<string, string>> {
  const raw = await AsyncStorage.getItem(STORE_KEY).catch(() => null);
  try {
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const writeAddresses = (addresses: Record<string, string>) => AsyncStorage.setItem(STORE_KEY, JSON.stringify(addresses)).catch(() => undefined);

/** Where each unfinished upload lives on the server, by the file's `clientKey`. */
export const phoneResumeStore: ResumeStore = {
  get: async (key) => (await readAddresses())[key] ?? null,
  set: async (key, url) => writeAddresses({ ...(await readAddresses()), [key]: url }),
  async forget(key) {
    const { [key]: _gone, ...rest } = await readAddresses();
    await writeAddresses(rest);
  },
};

/** At sign-out: the unfinished uploads were of whoever left. */
export const forgetAllResumableUploads = (): Promise<void> => AsyncStorage.removeItem(STORE_KEY).catch(() => undefined);
