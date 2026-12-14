'use client';

import { useActionState, useEffect, useState } from 'react';
import {
  APP_SCREENS,
  BANNER_COLORS,
  BANNER_ICONS,
  LIMITS,
  type BannerColor,
  type BannerIcon,
} from '@/lib/banners';
import type { Banner } from '@/server/admin/banners';
import { deleteBannerAction, saveBannerAction, type BannerState } from './bannerActions';

/** The app's colours for each name (background, accent), as in HomeAds.kt. */
const COLORS: Record<BannerColor, [string, string]> = {
  blue: ['#EAF2FF', '#1D4ED8'],
  teal: ['#E6F7F6', '#0F766E'],
  gold: ['#FFF3D6', '#8A5A00'],
  red: ['#FDE6E1', '#B8321C'],
  purple: ['#F3F0FC', '#5B3BA8'],
  green: ['#EEF6F0', '#0A7F3F'],
};

/** Stand-ins for the app's Material icons, for the preview only. */
const ICONS: Record<BannerIcon, string> = {
  trophy: '🏆',
  friends: '👥',
  camera: '📷',
  fire: '🔥',
  walk: '🚶',
  run: '🏃',
  heart: '♡',
  gift: '🎁',
  star: '☆',
  water: '🥤',
};

const ICON_NAMES: Record<BannerIcon, string> = {
  trophy: 'Trophy',
  friends: 'Add friends',
  camera: 'Camera',
  fire: 'Fire',
  walk: 'Walker',
  run: 'Runner',
  heart: 'Heart',
  gift: 'Gift',
  star: 'Star',
  water: 'Drink',
};

function Result({ state }: { state: BannerState }) {
  if (state.error)
    return (
      <p role="alert" className="type-web-small text-tomato-text">
        {state.error}
      </p>
    );
  if (state.done)
    return (
      <p role="status" className="type-web-small text-deep">
        {state.done}
      </p>
    );
  return null;
}

const pill = 'type-web-small rounded-pill px-4 py-2 font-bold disabled:opacity-50';
const input =
  'type-web-small w-full rounded-[10px] border-[1.5px] border-line bg-white px-3 py-2 focus:border-deep focus:outline-none';

type Draft = {
  label: string;
  title: string;
  subtitle: string;
  cta: string;
  color: BannerColor;
  icon: BannerIcon;
};

/** The banner roughly as the app draws it (322 × 148 on a typical phone). */
export function BannerPreview({ b, off = false }: { b: Draft; off?: boolean }) {
  const [bg, accent] = COLORS[b.color];
  return (
    <div
      aria-label={`Preview: ${b.title}`}
      className={`relative h-[148px] w-[322px] max-w-full shrink-0 overflow-hidden rounded-[16px] ${off ? 'opacity-50' : ''}`}
      style={{ background: bg }}
    >
      <div
        className="absolute top-1/2 right-[-24px] size-[120px] -translate-y-1/2 rounded-full"
        style={{ background: `${accent}1F` }}
      />
      <div className="absolute top-1/2 right-[14px] -translate-y-1/2 text-[40px] leading-none">
        {ICONS[b.icon]}
      </div>
      <div className="absolute inset-0 flex flex-col py-3 pr-[92px] pl-4">
        {b.label && <div className="truncate text-[13px] text-muted">{b.label}</div>}
        <div className="truncate text-[17px] font-semibold" style={{ color: accent }}>
          {b.title || 'Title'}
        </div>
        <div className="line-clamp-2 flex-1 pt-0.5 text-[13px] text-ink">{b.subtitle}</div>
        {b.cta && (
          <span
            className="inline-flex h-8 w-fit items-center rounded-full px-[14px] text-[13px] font-bold whitespace-nowrap text-white"
            style={{ background: accent }}
          >
            {b.cta.toUpperCase()}
          </span>
        )}
      </div>
    </div>
  );
}

function linkKind(link: string | null) {
  if (!link) return 'none';
  return link.startsWith('stepq://') ? 'app' : 'web';
}

/** Add a banner (no `banner`) or edit one, with a live preview. */
function BannerForm({
  banner,
  nextPosition,
  onDone,
}: {
  banner?: Banner;
  nextPosition: number;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<BannerState, FormData>(saveBannerAction, {});
  const [draft, setDraft] = useState<Draft>({
    label: banner?.label ?? '',
    title: banner?.title ?? '',
    subtitle: banner?.subtitle ?? '',
    cta: banner?.cta ?? '',
    color: banner?.color ?? 'blue',
    icon: banner?.icon ?? 'walk',
  });
  const [kind, setKind] = useState(linkKind(banner?.link ?? null));
  useEffect(() => {
    if (state.done) onDone?.();
  }, [state, onDone]);
  const set = (k: keyof Draft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));
  const text = (k: 'label' | 'title' | 'subtitle' | 'cta', label: string, hint: string) => (
    <label className="flex flex-col gap-1">
      <span className="type-web-small font-bold">
        {label}{' '}
        <span className="font-normal text-muted">
          {hint} · {draft[k].length}/{LIMITS[k]}
        </span>
      </span>
      <input
        name={k}
        value={draft[k]}
        onChange={set(k)}
        maxLength={LIMITS[k]}
        required={k === 'title'}
        className={input}
      />
    </label>
  );
  return (
    <form action={action} className="flex flex-col gap-4 lg:flex-row">
      {banner && <input type="hidden" name="id" value={banner.id} />}
      <div className="grid flex-1 gap-3 sm:grid-cols-2">
        {text('title', 'Title', 'one line')}
        {text('label', 'Small line above', 'optional')}
        <div className="sm:col-span-2">{text('subtitle', 'Text', 'up to two lines')}</div>
        {text('cta', 'Button', 'optional, no button if empty')}
        <label className="flex flex-col gap-1">
          <span className="type-web-small font-bold">
            Order <span className="font-normal text-muted">lowest shows first</span>
          </span>
          <input
            name="position"
            type="number"
            min={0}
            max={999}
            defaultValue={banner?.position ?? nextPosition}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="type-web-small font-bold">Colour</span>
          <select name="color" value={draft.color} onChange={set('color')} className={input}>
            {BANNER_COLORS.map((c) => (
              <option key={c} value={c}>
                {c[0]!.toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="type-web-small font-bold">Icon</span>
          <select name="icon" value={draft.icon} onChange={set('icon')} className={input}>
            {BANNER_ICONS.map((i) => (
              <option key={i} value={i}>
                {ICONS[i]} {ICON_NAMES[i]}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-2 sm:col-span-2">
          <legend className="type-web-small mb-1 font-bold">Tapping the banner</legend>
          <div className="flex flex-wrap gap-4">
            {(
              [
                ['none', 'Does nothing'],
                ['web', 'Opens a web page'],
                ['app', 'Opens a screen in the app'],
              ] as const
            ).map(([v, l]) => (
              <label key={v} className="type-web-small flex items-center gap-2">
                <input
                  type="radio"
                  name="linkKind"
                  value={v}
                  checked={kind === v}
                  onChange={() => setKind(v)}
                />
                {l}
              </label>
            ))}
          </div>
          {kind === 'web' && (
            <input
              name="linkUrl"
              type="url"
              inputMode="url"
              placeholder="https://"
              pattern="https://.+"
              required
              maxLength={LIMITS.link}
              defaultValue={linkKind(banner?.link ?? null) === 'web' ? (banner?.link ?? '') : ''}
              className={input}
            />
          )}
          {kind === 'app' && (
            <select
              name="linkScreen"
              defaultValue={banner?.link?.replace('stepq://', '') ?? 'challenges'}
              className={input}
            >
              {Object.entries(APP_SCREENS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </fieldset>
        <label className="type-web-small flex items-center gap-2 sm:col-span-2">
          <input type="checkbox" name="active" defaultChecked={banner?.active ?? true} />
          Show in the app
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={pending} className={`${pill} bg-deep text-white`}>
            {banner ? 'Save' : 'Add banner'}
          </button>
          <Result state={state} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="type-label text-muted">Preview</span>
        <BannerPreview b={draft} />
      </div>
    </form>
  );
}

function DeleteButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState<BannerState, FormData>(deleteBannerAction, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm('Delete this banner for good? Switching it off hides it instead.'))
          e.preventDefault();
      }}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className={`${pill} bg-page text-tomato-text`}>
        Delete
      </button>
      <Result state={state} />
    </form>
  );
}

const linkLabel = (link: string | null) => {
  if (!link) return 'Tap does nothing';
  if (link.startsWith('stepq://'))
    return `Opens ${APP_SCREENS[link.slice(8) as keyof typeof APP_SCREENS] ?? link}`;
  return `Opens ${link}`;
};

/** Every banner, in the order the app shows them, each editable; then a form to add one. */
export function BannerList({ banners }: { banners: Banner[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const live = banners.filter((b) => b.active).length;
  const nextPosition = banners.reduce((m, b) => Math.max(m, b.position), 0) + 1;
  return (
    <>
      <section className="rounded-card bg-white p-5 shadow-card">
        <h2 className="type-app-subheading mb-1">
          Banners ({live} showing{banners.length > live ? `, ${banners.length - live} off` : ''})
        </h2>
        <p className="type-web-small mb-2 text-muted">
          Keep it to about five showing. Titles longer than about 20 characters get cut off on small
          phones.
        </p>
        <ul>
          {banners.map((b) => (
            <li key={b.id} className="flex flex-col gap-3 py-4 edge-b">
              {editing === b.id ? (
                <>
                  <BannerForm
                    banner={b}
                    nextPosition={nextPosition}
                    onDone={() => setEditing(null)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className={`${pill} bg-page text-ink`}
                    >
                      Cancel
                    </button>
                    <DeleteButton id={b.id} />
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  <BannerPreview b={b} off={!b.active} />
                  <div className="min-w-[200px] flex-1">
                    <div className="type-web-body-strong">
                      {b.position}. {b.title}
                      {!b.active && (
                        <span className="type-web-small ml-2 rounded-full bg-page px-2 py-0.5 font-bold text-muted">
                          Off
                        </span>
                      )}
                    </div>
                    <div className="type-web-small mt-1 break-all text-muted">
                      {linkLabel(b.link)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(b.id)}
                    className={`${pill} bg-deep text-white`}
                  >
                    Edit
                  </button>
                </div>
              )}
            </li>
          ))}
          {banners.length === 0 && (
            <li className="type-web-small py-4 text-muted">
              No banners. Home shows none until you add one.
            </li>
          )}
        </ul>
      </section>
      <section className="rounded-card bg-white p-5 shadow-card">
        <h2 className="type-app-subheading mb-3">Add a banner</h2>
        {adding ? (
          <BannerForm nextPosition={nextPosition} onDone={() => setAdding(false)} />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={`${pill} bg-deep text-white`}
          >
            New banner
          </button>
        )}
      </section>
    </>
  );
}
