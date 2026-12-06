import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));

const { CookieNotice, NOTICE_KEY } = await import('./CookieNotice');
const { countingAllowed } = await import('./Tracker');

beforeEach(() => {
  pathname = '/';
  window.localStorage.clear();
});

describe('CookieNotice', () => {
  it('shows once; OK hides it for good and keeps counting on', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<CookieNotice />);
    const notice = await screen.findByRole('region', { name: 'Cookie notice' });
    expect(notice).toHaveTextContent("We don't use tracking cookies.");
    expect(screen.getByRole('link', { name: 'Cookie policy' })).toHaveAttribute('href', '/cookies');
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('region', { name: 'Cookie notice' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(NOTICE_KEY)).toBe('ok');
    expect(countingAllowed()).toBe(true);
    unmount();
    render(<CookieNotice />);
    expect(screen.queryByRole('region', { name: 'Cookie notice' })).not.toBeInTheDocument();
  });

  it('"Turn off counting" turns anonymous counting off and hides the notice', async () => {
    const user = userEvent.setup();
    render(<CookieNotice />);
    await user.click(await screen.findByRole('button', { name: 'Turn off counting' }));
    expect(countingAllowed()).toBe(false);
    expect(screen.queryByRole('region', { name: 'Cookie notice' })).not.toBeInTheDocument();
  });

  it('stays off the cookie policy page itself', () => {
    pathname = '/cookies';
    render(<CookieNotice />);
    expect(screen.queryByRole('region', { name: 'Cookie notice' })).not.toBeInTheDocument();
  });
});
