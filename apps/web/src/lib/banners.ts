/** Home banner choices, shared by the admin panel's form and its server checks. */

/** Must match the check in the app's 20261214000000_home_banners.sql. */
export const BANNER_COLORS = ['blue', 'teal', 'gold', 'red', 'purple', 'green'] as const;
export type BannerColor = (typeof BANNER_COLORS)[number];
export const BANNER_ICONS = [
  'trophy',
  'friends',
  'camera',
  'fire',
  'walk',
  'run',
  'heart',
  'gift',
  'star',
  'water',
] as const;
export type BannerIcon = (typeof BANNER_ICONS)[number];

/** Screens a banner can open in the app, as `stepq://<screen>`. */
export const APP_SCREENS = {
  challenges: 'Challenges tab',
  friends: 'Friends tab',
  streaks: 'Streaks',
  selfie: 'Step selfie camera',
} as const;

export const LIMITS = { label: 40, title: 40, subtitle: 90, cta: 16, link: 500 } as const;
