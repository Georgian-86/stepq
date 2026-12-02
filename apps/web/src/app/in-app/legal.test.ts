import { describe, expect, it } from 'vitest';
import { IN_APP_DOCS, isInAppDoc, linksForApp } from './legal';

describe('in-app legal pages', () => {
  it('keeps links between legal pages in the app version', () => {
    expect(linksForApp('see [rules](/terms#community-rules) and [here](/grievance).')).toBe(
      'see [rules](/in-app/terms#community-rules) and [here](/in-app/grievance).',
    );
    expect(linksForApp('[form](/?modal=founder&topic=privacy)')).toBe(
      '[form](/?modal=founder&topic=privacy)',
    );
    expect(linksForApp('[x](/termsandmore)')).toBe('[x](/termsandmore)');
  });

  it('knows its pages', () => {
    expect(isInAppDoc('privacy')).toBe(true);
    expect(isInAppDoc('delete-account')).toBe(true);
    expect(isInAppDoc('admin')).toBe(false);
    expect(isInAppDoc('toString')).toBe(false);
    expect(Object.keys(IN_APP_DOCS)).toHaveLength(5);
  });

  it('has the contest rules the app links to', () => {
    expect(IN_APP_DOCS.terms.markdown).toContain('# Challenges and rewards');
  });
});
