/**
 * Preview builds (`NEXT_PUBLIC_PREVIEW_MODE=1`, inlined at build time) run without any
 * Firebase project: nothing initialises Firebase, callables are simulated in the browser
 * (see previewApi.ts), live data reads as empty, and every page is noindex.
 */
export const PREVIEW_MODE = process.env.NEXT_PUBLIC_PREVIEW_MODE === '1';

/** Replaces any "sent / emailed / recorded / we'll reply" sentence in a preview build. */
export const PREVIEW_NOTHING_SAVED = 'Preview: nothing was saved or emailed.';
/** Above Pay in a preview build: there is no Razorpay there, so Pay skips the payment. */
export const PREVIEW_PAY_NOTE = 'Preview: Pay skips the payment. Nothing is charged or saved.';
