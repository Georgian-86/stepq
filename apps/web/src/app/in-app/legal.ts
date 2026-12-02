import { COOKIE_POLICY, DELETE_ACCOUNT, GRIEVANCE, PRIVACY_POLICY, TERMS } from '@/content/legal';

/**
 * The legal pages as the StepQ app shows them in its in-app browser: the same text as
 * /privacy, /terms and so on, without the site's menu, footer and waitlist pop-ups.
 */
export const IN_APP_DOCS = {
  privacy: { title: 'Privacy policy', markdown: PRIVACY_POLICY },
  terms: { title: 'Terms of use', markdown: TERMS },
  grievance: { title: 'Grievance officer', markdown: GRIEVANCE },
  cookies: { title: 'Cookie policy', markdown: COOKIE_POLICY },
  'delete-account': { title: 'Delete your account', markdown: DELETE_ACCOUNT },
} as const;

export type InAppDoc = keyof typeof IN_APP_DOCS;

export const isInAppDoc = (s: string): s is InAppDoc => Object.hasOwn(IN_APP_DOCS, s);

/** Links between legal pages stay in their app versions: `](/terms#x)` → `](/in-app/terms#x)`. */
export function linksForApp(markdown: string): string {
  return markdown.replace(
    /\]\(\/(privacy|terms|grievance|cookies|delete-account)(?=[)#?])/g,
    '](/in-app/$1',
  );
}
