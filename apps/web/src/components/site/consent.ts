'use client';

import { PREVIEW_MODE } from '@/lib/preview';

/** This browser's cookie consent: a random id, the choice, the banner version and when. */
export const CONSENT_KEY = 'stepq.consent';
/** Bump when the banner asks for something new: everyone is asked again. */
export const CONSENT_VERSION = '2026-12-06';
/** Fired on window when the choice changes, so the banner and /cookies stay in step. */
export const CONSENT_EVENT = 'stepq:consent';

export type ConsentChoice = 'accepted' | 'declined';
export type ConsentSource = 'banner' | 'settings';
export type Consent = { id: string; choice: ConsentChoice; version: string; at: string };

/** Items from the earlier notice, cleared once a choice is saved. */
const LEGACY_KEYS = ['stepq.cookieNotice', 'stepq.noCount'];

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function stored(): Partial<Consent> | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    return raw ? (JSON.parse(raw) as Partial<Consent>) : null;
  } catch {
    return null;
  }
}

/** The choice made for the current banner version, or null when none was made yet. */
export function readConsent(): Consent | null {
  const c = stored();
  if (
    !c ||
    typeof c.id !== 'string' ||
    (c.choice !== 'accepted' && c.choice !== 'declined') ||
    c.version !== CONSENT_VERSION ||
    typeof c.at !== 'string'
  ) {
    return null;
  }
  return c as Consent;
}

/**
 * Saves the choice in this browser and records it on the server (/api/consent) as proof of
 * consent: the browser's random consent id, the choice, the banner version, where it was made
 * and when. Nothing that identifies the person is sent. The id stays the same across changes,
 * so a later change of mind is linked to the first answer.
 */
export function saveConsent(choice: ConsentChoice, source: ConsentSource): Consent {
  const consent: Consent = {
    id: typeof stored()?.id === 'string' ? stored()!.id! : newId(),
    choice,
    version: CONSENT_VERSION,
    at: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
    for (const k of LEGACY_KEYS) window.localStorage.removeItem(k);
  } catch {
    // Storage blocked: the banner shows again next time, which is harmless.
  }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: consent }));
  if (!PREVIEW_MODE) {
    const body = JSON.stringify({
      id: consent.id,
      choice,
      version: consent.version,
      source,
      path: location.pathname,
    });
    try {
      if (!navigator.sendBeacon?.('/api/consent', new Blob([body], { type: 'application/json' }))) {
        void fetch('/api/consent', { method: 'POST', body, keepalive: true }).catch(() => {});
      }
    } catch {
      // Recording is best-effort; the choice itself is already in force in this browser.
    }
  }
  return consent;
}
