import { describe, expect, it } from 'vitest';
import { linkFrom, parseBanner } from './banners';

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

const base = {
  title: 'Walk with friends',
  label: 'Better together',
  subtitle: 'Invite friends.',
  cta: 'Invite',
  color: 'teal',
  icon: 'friends',
  position: '2',
  active: 'on',
  linkKind: 'none',
};

describe('home banners', () => {
  it('reads a banner from the form', () => {
    expect(parseBanner(form(base))).toMatchObject({
      id: null,
      title: 'Walk with friends',
      position: 2,
      link: null,
      active: true,
    });
  });

  it('switched off when the box is unticked', () => {
    const { active, ...rest } = base;
    void active;
    expect(parseBanner(form(rest)).active).toBe(false);
  });

  it('needs a title and keeps text short', () => {
    expect(() => parseBanner(form({ ...base, title: ' ' }))).toThrow('title');
    expect(() => parseBanner(form({ ...base, title: 'x'.repeat(41) }))).toThrow('title');
    expect(() => parseBanner(form({ ...base, cta: 'x'.repeat(17) }))).toThrow('button text');
  });

  it('only allows known colours and icons', () => {
    expect(() => parseBanner(form({ ...base, color: 'pink' }))).toThrow('colour');
    expect(() => parseBanner(form({ ...base, icon: 'rocket' }))).toThrow('icon');
  });

  it('links to https pages or app screens only', () => {
    expect(linkFrom('web', 'https://stepq.in/offer', '')).toBe('https://stepq.in/offer');
    expect(linkFrom('app', '', 'challenges')).toBe('stepq://challenges');
    expect(linkFrom('none', 'https://x.y', 'friends')).toBeNull();
    expect(() => linkFrom('web', 'http://stepq.in', '')).toThrow('https://');
    expect(() => linkFrom('web', 'javascript:alert(1)', '')).toThrow('https://');
    expect(() => linkFrom('app', '', 'settings')).toThrow('app screen');
  });
});
