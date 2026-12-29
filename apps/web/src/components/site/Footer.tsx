import Link from 'next/link';
import type { ReactNode } from 'react';
import { site, type SiteContent } from '@/content/site';
import { ModalLink } from './ModalLink';
import { GUTTER, HIT_44, WAITLIST_HREF } from './links';
import { Wordmark } from './Wordmark';

/** 40 px rows as in Figma; the pseudo-element extends the target 2 px above and below (44 px). */
const linkClass =
  "type-web-small relative inline-flex min-h-[40px] items-center text-ink transition-colors hover:text-deep after:absolute after:inset-x-0 after:-inset-y-[2px] after:content-['']";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-[2px]">
      <h2 className="type-label text-muted">{title}</h2>
      <ul className="flex flex-col gap-[2px]">{children}</ul>
    </div>
  );
}

/**
 * Launch-site badges (Fazier, Produk.co), in the bottom row opposite the copyright with a
 * "Featured on" label. Both are drawn at one height so they line up; widths follow each badge.
 */
const LAUNCH_BADGES = [
  {
    href: 'https://fazier.com/launches/stepq.in',
    src: 'https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=launched&theme=light',
    alt: 'Fazier badge',
  },
  {
    href: 'https://produk.co/en/stepq?ref=badge',
    src: 'https://produk.co/en/badge/stepq.svg',
    alt: 'StepQ on Produk.co',
  },
] as const;

/** Web footer (Figma `9:44`). Press kit stays hidden until it exists; null socials are hidden. */
export function Footer({ content = site }: { content?: SiteContent }) {
  const socials: [label: string, href: string][] = [];
  if (content.socials.instagram) socials.push(['Instagram', content.socials.instagram]);
  if (content.socials.linkedin) socials.push(['LinkedIn', content.socials.linkedin]);
  if (content.socials.youtube) socials.push(['YouTube', content.socials.youtube]);

  return (
    <footer className="bg-mint">
      <div className={`mx-auto flex max-w-[1440px] flex-col pt-[64px] pb-[40px] ${GUTTER}`}>
        <div className="grid gap-[40px] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-[64px]">
          <div className="flex flex-col gap-[12px]">
            <Link href="/" aria-label="StepQ home" className={`self-start ${HIT_44}`}>
              <Wordmark size="footer" />
            </Link>
            <p className="type-web-body-strong text-ink">Chalo, chalte hain.</p>
            <p className="type-web-small text-muted">
              A walking app for India. Walk with friends <br className="hidden sm:inline" />
              and earn rewards for every step milestone.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-l gap-y-[40px] sm:grid-cols-3">
            <Column title="Get involved">
              <li>
                <Link href={WAITLIST_HREF} className={linkClass}>
                  Join the waitlist
                </Link>
              </li>
              <li>
                <Link href="/join-the-team" className={linkClass}>
                  Join the team
                </Link>
              </li>
              <li>
                <Link href="/fund" className={linkClass}>
                  Fund StepQ
                </Link>
              </li>
              <li>
                <Link href="/ambassadors" className={linkClass}>
                  Become an ambassador
                </Link>
              </li>
            </Column>
            <Column title="Company">
              <li>
                <Link href="/blog" className={linkClass}>
                  Blog
                </Link>
              </li>
              <li>
                <ModalLink modal="founder" params={{ topic: 'partnership' }} className={linkClass}>
                  Collaborate with us
                </ModalLink>
              </li>
              <li>
                <Link href="/privacy" className={linkClass}>
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className={linkClass}>
                  Terms of use
                </Link>
              </li>
              <li>
                <Link href="/grievance" className={linkClass}>
                  Grievance officer
                </Link>
              </li>
            </Column>
            <Column title="Contact">
              <li>
                <a href={`mailto:${content.contactEmail}`} className={linkClass}>
                  {content.contactEmail}
                </a>
              </li>
              {socials.map(([label, href]) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    {label}
                  </a>
                </li>
              ))}
            </Column>
          </div>
        </div>
        <div className="mt-[40px] flex flex-col-reverse gap-m border-t border-line pt-[20px] md:flex-row md:items-center md:justify-between">
          <p className="type-web-small text-muted">© 2026 StepQ. Made in India.</p>
          <div className="flex flex-wrap items-center gap-s">
            <h2 className="type-label text-muted">Featured on</h2>
            <ul aria-label="StepQ on launch sites" className="flex flex-wrap items-center gap-xs">
              {LAUNCH_BADGES.map((b) => (
                <li key={b.href}>
                  <a
                    href={b.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center rounded-[8px] transition-opacity hover:opacity-80"
                  >
                    <img
                      src={b.src}
                      alt={b.alt}
                      height={36}
                      loading="lazy"
                      className="h-[36px] w-auto"
                    />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
