import { describe, expect, it } from 'vitest';
import { openInAppHref, profileUsername } from './profileLink';

describe('profileUsername', () => {
  it('accepts usernames the app allows', () => {
    expect(profileUsername('riya.walks')).toBe('riya.walks');
    expect(profileUsername('%40Riya.Walks')).toBe('riya.walks');
    expect(profileUsername('a_b')).toBe('a_b');
  });

  it('rejects anything else', () => {
    for (const bad of ['ab', 'a'.repeat(21), 'has space', '<script>', '..%2F..', '%E0%A4%A']) {
      expect(profileUsername(bad)).toBeNull();
    }
  });
});

describe('openInAppHref', () => {
  it('opens the app on the person, with the site as fallback', () => {
    const href = openInAppHref('riya.walks');
    expect(href.startsWith('intent://u/riya.walks#Intent;scheme=stepq;package=in.stepq.app;')).toBe(
      true,
    );
    expect(href).toContain('S.browser_fallback_url=https%3A%2F%2Fstepq.in%2F%3Fref%3Dprofile');
  });
});
