import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

const { CookieNotice } = await import('./CookieNotice');
const { ConsentSettings } = await import('./ConsentSettings');
const { CONSENT_KEY, CONSENT_VERSION, readConsent } = await import('./consent');
const { countingAllowed } = await import('./Tracker');

const beacon = vi.fn<(url: string, body: Blob) => boolean>(() => true);

beforeEach(() => {
  pathname = '/';
  window.localStorage.clear();
  beacon.mockClear();
  Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
});
afterEach(() => vi.restoreAllMocks());

async function sent(i = 0) {
  const [url, blob] = beacon.mock.calls[i]!;
  return { url, body: JSON.parse(await blob.text()) as Record<string, unknown> };
}

describe('CookieNotice', () => {
  it('counts nothing until a choice; Accept saves, records and hides it for good', async () => {
    const user = userEvent.setup();
    expect(countingAllowed()).toBe(false);
    const { unmount } = render(<CookieNotice />);
    const banner = await screen.findByRole('region', { name: 'Cookie consent' });
    expect(banner).toHaveTextContent('Your privacy, your choice');
    expect(screen.getByRole('link', { name: 'Cookie policy' })).toHaveAttribute('href', '/cookies');
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.queryByRole('region', { name: 'Cookie consent' })).not.toBeInTheDocument();
    const saved = readConsent()!;
    expect(saved).toMatchObject({ choice: 'accepted', version: CONSENT_VERSION });
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(countingAllowed()).toBe(true);
    expect(await sent()).toEqual({
      url: '/api/consent',
      body: {
        id: saved.id,
        choice: 'accepted',
        version: CONSENT_VERSION,
        source: 'banner',
        path: '/',
      },
    });
    unmount();
    render(<CookieNotice />);
    expect(screen.queryByRole('region', { name: 'Cookie consent' })).not.toBeInTheDocument();
  });

  it('Decline keeps counting off and is recorded too', async () => {
    const user = userEvent.setup();
    render(<CookieNotice />);
    await user.click(await screen.findByRole('button', { name: 'Decline' }));
    expect(readConsent()?.choice).toBe('declined');
    expect(countingAllowed()).toBe(false);
    expect((await sent()).body.choice).toBe('declined');
  });

  it('asks again when the banner version changes', async () => {
    window.localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ id: 'x', choice: 'accepted', version: '2000-01-01', at: '2000-01-01' }),
    );
    render(<CookieNotice />);
    expect(await screen.findByRole('region', { name: 'Cookie consent' })).toBeInTheDocument();
    expect(countingAllowed()).toBe(false);
  });

  it('stays off the cookie policy page itself', () => {
    pathname = '/cookies';
    render(<CookieNotice />);
    expect(screen.queryByRole('region', { name: 'Cookie consent' })).not.toBeInTheDocument();
  });
});

describe('ConsentSettings', () => {
  it('changes the choice on /cookies with the same consent id', async () => {
    const user = userEvent.setup();
    pathname = '/cookies';
    render(<ConsentSettings />);
    expect(await screen.findByRole('status')).toHaveTextContent("You haven't chosen yet");
    await user.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.getByRole('status')).toHaveTextContent('You accepted');
    const first = readConsent()!;
    await user.click(screen.getByRole('button', { name: 'Decline' }));
    expect(screen.getByRole('status')).toHaveTextContent('You declined');
    expect(readConsent()).toMatchObject({ id: first.id, choice: 'declined' });
    expect((await sent(1)).body).toMatchObject({ id: first.id, source: 'settings' });
  });
});
