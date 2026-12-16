import { describe, expect, it } from 'vitest';
import { foreignNoticeId, javaStringHash, MAX_NOTICE_IDS, NATIVE_SUMMARY_NOTICE_ID, nativeNoticeIdOf, noticeIdsToAsk } from './nativeNotice';

describe('javaStringHash', () => {
  it('matches Java String.hashCode on known values, overflow included', () => {
    // Arrange: values printed by jshell (JDK 17), a real Mongo id included.
    const cases: [string, number][] = [['', 0], ['hello', 99162322], ['Hello World', -862545276], ['6adccc2c5a210fa4025f6b5d', -2006421699]];
    // Act + Assert
    for (const [text, hash] of cases) expect(javaStringHash(text)).toBe(hash);
  });
});

describe('nativeNoticeIdOf', () => {
  it('is AvisoDeMensaje.idDe: 0x2B00 xor hashCode, a 32-bit int', () => {
    expect(nativeNoticeIdOf('hello')).toBe(0x2b00 ^ 99162322);
    // jshell: 0x2B00 ^ "6adccc2c5a210fa4025f6b5d".hashCode()
    expect(nativeNoticeIdOf('6adccc2c5a210fa4025f6b5d')).toBe(-2006432707);
    expect(nativeNoticeIdOf('6adccc2c5a210fa4025f6b5d')).not.toBe(NATIVE_SUMMARY_NOTICE_ID);
  });
});

describe('foreignNoticeId', () => {
  it('reads the id of a notice the app drew natively', () => {
    expect(foreignNoticeId(`expo-notifications://foreign_notifications?id=${nativeNoticeIdOf('hello')}`)).toBe(nativeNoticeIdOf('hello'));
    expect(foreignNoticeId('expo-notifications://foreign_notifications?id=-123')).toBe(-123);
  });

  it('ignores expo\'s own notices, tagged ones and junk', () => {
    expect(foreignNoticeId('chat-6adccc2c5a210fa4025f6b5d')).toBeNull();
    expect(foreignNoticeId('expo-notifications://foreign_notifications?tag=x&id=5')).toBeNull();
    expect(foreignNoticeId('expo-notifications://foreign_notifications?id=abc')).toBeNull();
  });
});

describe('noticeIdsToAsk', () => {
  it('keeps whole 32-bit ids once, without the summary, capped', () => {
    expect(noticeIdsToAsk([5, 5, NATIVE_SUMMARY_NOTICE_ID, 1.5, 'x', 2 ** 40, -7])).toEqual([5, -7]);
    expect(noticeIdsToAsk(Array.from({ length: 200 }, (_, index) => index + 1))).toHaveLength(MAX_NOTICE_IDS);
  });
});
