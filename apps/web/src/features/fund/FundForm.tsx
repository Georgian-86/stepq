'use client';

import { AMOUNT_PRESETS, backingInput } from '@stepq/schemas';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { PreviewNote } from '@/components/site/PreviewNote';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { call } from '@/lib/api';
import { PREVIEW_MODE, PREVIEW_PAY_NOTE } from '@/lib/preview';
import { useZodForm } from '@/lib/useZodForm';
import { formatInr, parseAmount, payLabel, thankYouHref } from './amount';
import { CheckoutDismissed, payWithCheckout } from './checkout';
import { FormPrivacyNote } from '@/components/site/FormPrivacyNote';

type Choice = `${(typeof AMOUNT_PRESETS)[number]}` | 'other';

/** Figma's sample state: ₹501 selected (`10:384`). */
const DEFAULT_AMOUNT = 501;

const CHIPS: { value: Choice; label: string }[] = [
  ...AMOUNT_PRESETS.map((n) => ({ value: `${n}` as Choice, label: formatInr(n) })),
  { value: 'other', label: 'Other' },
];

const LABELS = {
  name: 'Name',
  phone: 'Contact number',
  amount: 'Amount',
  showOnWall: 'Show my name on the sponsor wall',
};

/**
 * W06 "Your details" (`10:373`). Pay records the backing and opens a Razorpay order for it
 * (`recordBacking`), then Razorpay Checkout takes the payment (UPI, cards, net banking or
 * wallets). Once StepQ's server confirms it with Razorpay (`confirmBacking`), W08 opens.
 */
export function FundForm() {
  const router = useRouter();
  const form = useZodForm(backingInput, {
    idPrefix: 'fund',
    initial: { amount: DEFAULT_AMOUNT, showOnWall: true },
  });
  const { values, errors, setValue, setErrors, validateField } = form;
  const [choice, setChoice] = useState<Choice>(`${DEFAULT_AMOUNT}`);
  const [amountText, setAmountText] = useState(`${DEFAULT_AMOUNT}`);
  const [cancelled, setCancelled] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  function choose(next: Choice) {
    setChoice(next);
    if (next === 'other') {
      setAmountText('');
      setValue('amount', undefined);
      amountRef.current?.focus();
    } else {
      setAmountText(next);
      setValue('amount', Number(next));
      // A preset is always valid: drop a stale "Enter an amount".
      setErrors((prev) => {
        const next = { ...prev };
        delete next.amount;
        return next;
      });
    }
  }

  function typeAmount(text: string) {
    setChoice('other');
    setAmountText(text);
    setValue('amount', parseAmount(text));
  }

  const submit = form.submit(async (data) => {
    setCancelled(false);
    const order = await call('recordBacking', data);
    // Preview builds have no Razorpay keys: nothing is charged or saved.
    if (PREVIEW_MODE) {
      router.push(thankYouHref(order.amount));
      return;
    }
    let paid;
    try {
      paid = await payWithCheckout({
        keyId: order.keyId,
        orderId: order.orderId,
        amount: order.amount,
        name: data.name,
        phone: data.phone,
      });
    } catch (e) {
      // Closing Checkout is not an error: the form stays as it was for another try.
      if (e instanceof CheckoutDismissed) {
        setCancelled(true);
        return;
      }
      throw e;
    }
    await call('confirmBacking', {
      orderId: paid.razorpay_order_id,
      paymentId: paid.razorpay_payment_id,
      signature: paid.razorpay_signature,
    });
    router.push(thankYouHref(order.amount));
  });

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="fund-title"
      className="flex w-full flex-col gap-[20px] rounded-(--radius-form) bg-white p-l shadow-card sm:p-[36px] lg:w-[520px] lg:shrink-0"
    >
      <h2 id="fund-title" className="type-web-h2 text-ink">
        Your details
      </h2>
      <ErrorSummary
        errors={errors}
        labels={LABELS}
        fieldId={form.fieldId}
        submitCount={form.failedSubmits}
      />
      <Field label="Name" autoComplete="name" {...form.field('name')} error={errors.name} />
      <Field
        label="Contact number"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        {...form.field('phone')}
        error={errors.phone}
      />
      <ChipGroup
        id={form.fieldId('amountChoice')}
        label="Amount"
        options={CHIPS}
        value={choice}
        onChange={choose}
      />
      <Field
        ref={amountRef}
        id={form.fieldId('amount')}
        name="amount"
        label="Or enter an amount (₹)"
        inputMode="numeric"
        autoComplete="off"
        value={amountText}
        onChange={(e) => typeAmount(e.target.value)}
        onBlur={() => validateField('amount')}
        error={errors.amount}
      />
      <Checkbox
        id={form.fieldId('showOnWall')}
        name="showOnWall"
        label="Show my name on the sponsor wall"
        checked={values.showOnWall === true}
        onChange={(checked) => setValue('showOnWall', checked)}
      />
      {/* Honeypot: invisible to people, tempting to bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" {...form.field('website')} />
        </label>
      </div>
      <FormPrivacyNote purpose="verify your backing and, if you tick the box, show your first name on the wall" />
      {PREVIEW_MODE && <PreviewNote className="w-full">{PREVIEW_PAY_NOTE}</PreviewNote>}
      <Button type="submit" loading={form.submitting} className="w-full">
        {payLabel(values.amount)}
      </Button>
      {cancelled && !form.formError && (
        <p role="status" className="type-web-small text-muted">
          Payment cancelled. Nothing was charged; tap Pay to try again.
        </p>
      )}
      {form.formError && (
        <p role="alert" className="type-web-small text-tomato-text">
          {form.formError}
        </p>
      )}
      <p className="type-web-small flex gap-s text-muted">
        <Icon name="lock-muted" className="mt-[2px]" />
        Payments go through Razorpay. StepQ never sees your UPI PIN, card or bank details.
      </p>
    </form>
  );
}
