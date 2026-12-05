import type { ActionKind } from './actions';
import type { AmbassadorInput } from './ambassador';
import type { BackingInput, ConfirmBackingInput } from './backing';
import type { FounderMessageInput } from './founder';
import type { RequestParentConsentInput, RespondParentConsentInput } from './parentConsent';
import type { TeamApplicationInput } from './team';
import type { WaitlistInput } from './waitlist';

export interface Api {
  joinWaitlist: {
    in: WaitlistInput;
    out: { status: 'joined' | 'existing'; position: number; reserveToken?: string; email: string };
  };
  checkUsername: {
    in: { username: string };
    out: { available: boolean; reason?: 'invalid' | 'reserved' | 'taken' };
  };
  reserveUsername: { in: { username: string; reserveToken: string }; out: { username: string } };
  submitTeamApplication: { in: TeamApplicationInput; out: { firstName: string } };
  submitAmbassador: { in: AmbassadorInput; out: { firstName: string } };
  recordBacking: {
    in: BackingInput;
    /** The Razorpay order to open Checkout with (amount in rupees; keyId is public). */
    out: { reference: string; amount: number; orderId: string; keyId: string };
  };
  confirmBacking: { in: ConfirmBackingInput; out: { amount: number } };
  sendFounderMessage: { in: FounderMessageInput; out: { firstName: string } };
  describeAction: {
    in: { token: string };
    out: { kind: ActionKind; summary: string; done: boolean };
  };
  confirmAction: { in: { token: string }; out: { done: true } };
  requestParentConsent: { in: RequestParentConsentInput; out: { sentTo: string } };
  describeParentConsent: {
    in: { token: string };
    out: { childName: string; status: 'pending' | 'granted' | 'declined' | 'withdrawn' };
  };
  respondParentConsent: {
    in: RespondParentConsentInput;
    out: { status: 'granted' | 'declined' };
  };
}

export type ApiName = keyof Api;

export type ApiErrorCode =
  | 'invalid-argument'
  | 'already-exists'
  | 'resource-exhausted'
  | 'permission-denied'
  | 'not-found'
  | 'failed-precondition';

/** Shape of `HttpsError.details` for field-level validation errors. */
export interface ApiErrorDetails {
  fields: Record<string, string>;
}
