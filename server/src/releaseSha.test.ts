import { describe, expect, it } from 'vitest';
import { releaseShaOf } from './releaseSha.js';

describe('releaseShaOf', () => {
  it('reads the short commit from the Torre release folder the server runs in', () => {
    // Arrange
    const dir = '/Users/mini/deploys/chat/releases/20261216-013210-81deebe/server/dist';
    // Act
    const sha = releaseShaOf(dir);
    // Assert
    expect(sha).toBe('81deebe');
  });

  it('accepts a full 40-character commit', () => {
    expect(releaseShaOf('/d/releases/20261216-013210-81deebe5c0a1b2c3d4e5f60718293a4b5c6d7e8f/server/dist')).toBe('81deebe5c0a1b2c3d4e5f60718293a4b5c6d7e8f');
  });

  it('is null outside a release (development checkout)', () => {
    expect(releaseShaOf('/Users/jose/projects/lilachat/server/dist')).toBeNull();
  });

  it('ignores a folder that only looks like one (no time, not hex)', () => {
    expect(releaseShaOf('/d/20261216-81deebe/server')).toBeNull();
    expect(releaseShaOf('/d/20261216-013210-zzzzzzz/server')).toBeNull();
  });
});
