/** A StepQ username: 3–20 lowercase letters, numbers, dots or underscores (same rule as the app). */
const USERNAME = /^[a-z0-9._]{3,20}$/;

/** "@Riya.Walks" → "riya.walks", or null when it can't be a username. */
export function profileUsername(raw: string): string | null {
  let value: string;
  try {
    value = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const name = value.trim().replace(/^@/, '').toLowerCase();
  return USERNAME.test(name) ? name : null;
}

/** The app's package on Android, which owns stepq.in/u/* links (see /.well-known/assetlinks.json). */
export const ANDROID_PACKAGE = 'in.stepq.app';

/**
 * "Open in StepQ" on Android: Chrome opens the app on this person, or goes to the home page
 * when the app isn't installed.
 */
export function openInAppHref(username: string): string {
  const fallback = encodeURIComponent('https://stepq.in/?ref=profile');
  return `intent://u/${username}#Intent;scheme=stepq;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`;
}
