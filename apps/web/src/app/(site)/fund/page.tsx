import type { Metadata } from 'next';
import { GUTTER } from '@/components/site/links';
import { FundForm } from '@/features/fund/FundForm';

export const metadata: Metadata = {
  title: 'Fund StepQ',
  description:
    'Back StepQ with any amount through Razorpay. Once your payment goes through, your name joins the sponsor wall.',
};

const STEPS = [
  {
    title: 'Fill in your details',
    body: 'Your name, contact number and the amount you want to give.',
  },
  {
    title: 'Pay securely with Razorpay',
    body: 'Pay opens Razorpay. Pay with any UPI app, a card, net banking or a wallet.',
  },
  {
    title: 'Your payment is verified',
    body: 'Razorpay confirms it to StepQ straight away. StepQ may contact you on the number you gave.',
  },
];

/** W06 Fund StepQ (`10:337`); Pay opens Razorpay Checkout. */
export default function FundPage() {
  return (
    <section aria-labelledby="fund-page-title" className="bg-mango-soft">
      {/* lg+: intro on the left, form on the right (Figma). Below lg the form comes after the
          intro. */}
      <div
        className={`mx-auto grid max-w-[1440px] grid-cols-1 gap-[40px] py-[48px] lg:grid-cols-[minmax(0,1fr)_520px] lg:gap-x-[64px] lg:pt-[88px] lg:pb-[96px] ${GUTTER}`}
      >
        <div className="flex min-w-0 flex-col gap-l lg:col-start-1 lg:row-start-1">
          <h1
            id="fund-page-title"
            className="type-web-hero text-ink max-lg:text-[44px] max-lg:leading-[48px] max-lg:tracking-[-1px]"
          >
            Fund StepQ
          </h1>
          <p className="type-web-lead text-muted">
            Back StepQ with any amount. Once your payment goes through, your name joins the
            sponsor wall (if you choose to show it).
          </p>
          <ol className="flex flex-col gap-l">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex items-start gap-m">
                <span
                  aria-hidden="true"
                  className="type-web-body-strong shrink-0 rounded-pill bg-mango px-[14px] py-[6px] text-ink"
                >
                  {i + 1}
                </span>
                <div className="flex min-w-0 flex-col gap-[2px]">
                  <h2 className="type-web-body-strong text-ink">{step.title}</h2>
                  <p className="type-web-small text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <FundForm />
        </div>
      </div>
    </section>
  );
}
