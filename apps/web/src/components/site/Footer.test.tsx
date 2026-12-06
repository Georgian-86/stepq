import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { site } from '@/content/site';
import { Footer } from './Footer';

describe('Footer', () => {
  it('hides Press kit and every social link that is null', () => {
    render(
      <Footer
        content={{
          ...site,
          socials: { instagram: 'https://instagram.com/stepq', linkedin: null, youtube: null },
        }}
      />,
    );
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).queryByText('Press kit')).not.toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: 'Instagram' })).toHaveAttribute(
      'href',
      'https://instagram.com/stepq',
    );
    expect(within(footer).queryByText('LinkedIn')).not.toBeInTheDocument();
    expect(within(footer).queryByText('YouTube')).not.toBeInTheDocument();
  });

  it('links Collaborate to the founder modal with topic partnership, and mails connect@stepq.in', () => {
    render(<Footer />);
    expect(screen.getByRole('link', { name: 'Collaborate with us' })).toHaveAttribute(
      'href',
      '?modal=founder&topic=partnership',
    );
    expect(screen.getByRole('link', { name: 'connect@stepq.in' })).toHaveAttribute(
      'href',
      'mailto:connect@stepq.in',
    );
    expect(screen.getByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Grievance officer' })).toHaveAttribute(
      'href',
      '/grievance',
    );
    expect(screen.getByRole('link', { name: 'Cookie policy' })).toHaveAttribute('href', '/cookies');
    expect(screen.getByRole('link', { name: 'Delete your account' })).toHaveAttribute(
      'href',
      '/delete-account',
    );
    expect(screen.getByText('Chalo, chalte hain.')).toBeInTheDocument();
    expect(screen.getByText(/© 2026 StepQ\. Made in India\./)).toBeInTheDocument();
  });

  it('gives every footer link and the wordmark a hit area of at least 44 px without changing layout', () => {
    render(
      <Footer
        content={{
          ...site,
          socials: { instagram: 'https://instagram.com/stepq', linkedin: null, youtube: null },
        }}
      />,
    );
    const links = within(screen.getByRole('contentinfo')).getAllByRole('link');
    for (const link of links) {
      // Launch badges are 44 px tall images themselves.
      if (link.closest('ul[aria-label="StepQ on launch sites"]')) {
        expect(link.className).toContain('min-h-[44px]');
        continue;
      }
      // The wordmark and the small legal links in the bottom line keep their text size and
      // get a 44 px tall pseudo-element target instead.
      if (
        link.getAttribute('aria-label') === 'StepQ home' ||
        ['/cookies', '/delete-account'].includes(link.getAttribute('href') ?? '')
      ) {
        expect(link.className).toContain('after:h-[44px]');
      } else {
        // 40 px tall per Figma; the pseudo-element extends the target 2 px above and below.
        expect(link.className).toContain('min-h-[40px]');
        expect(link.className).toContain('after:-inset-y-[2px]');
      }
      expect(link.className).toMatch(/(^| )relative( |$)/);
      expect(link.className).toContain("after:content-['']");
    }
  });

  it('ends with the Fazier and Produk.co launch badges, opening in a new tab', () => {
    render(<Footer />);
    const fazier = screen.getByRole('link', { name: 'Fazier badge' });
    expect(fazier).toHaveAttribute('href', 'https://fazier.com/launches/stepq.in');
    expect(fazier).toHaveAttribute('target', '_blank');
    expect(within(fazier).getByRole('img')).toHaveAttribute(
      'src',
      'https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=launched&theme=light',
    );
    const produk = screen.getByRole('link', { name: 'StepQ on Produk.co' });
    expect(produk).toHaveAttribute('href', 'https://produk.co/en/stepq?ref=badge');
    expect(within(produk).getByRole('img')).toHaveAttribute(
      'src',
      'https://produk.co/en/badge/stepq.svg',
    );
  });
});
