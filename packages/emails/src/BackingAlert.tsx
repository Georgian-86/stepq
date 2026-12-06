import { CheckRow, Cta, Heading, Layout, P, Strong } from './Layout';

export type BackingAlertProps = {
  name: string;
  phone: string;
  amount: number;
  reference: string;
  /** Razorpay's payment id (pay_…), to find it in the Razorpay dashboard. */
  paymentId: string;
  paidAtIst: string;
  showOnWall: boolean;
  adminUrl: string;
};

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const backingAlertSubject = (p: BackingAlertProps) =>
  `New backing: ${rupees(p.amount)} from ${p.name}`;

/** To the founder once Razorpay confirms a Fund StepQ payment (no manual check needed). */
export function BackingAlert(p: BackingAlertProps & { siteUrl: string }) {
  return (
    <Layout siteUrl={p.siteUrl} preview={`${p.name} paid ${rupees(p.amount)} through Razorpay.`}>
      <Heading>{`New backing: ${rupees(p.amount)}`}</Heading>
      <P>
        {`${p.name} paid ${rupees(p.amount)} through Razorpay. The payment is confirmed${
          p.showOnWall ? ' and their name is on the sponsor wall' : ''
        }.`}
      </P>
      <Strong>Details</Strong>
      <CheckRow>{`Name: ${p.name}`}</CheckRow>
      <CheckRow>{`Phone: ${p.phone}`}</CheckRow>
      <CheckRow>{`Amount: ${rupees(p.amount)}`}</CheckRow>
      <CheckRow>{`Reference: ${p.reference}`}</CheckRow>
      <CheckRow>{`Razorpay payment: ${p.paymentId}`}</CheckRow>
      <CheckRow>{`Paid: ${p.paidAtIst}`}</CheckRow>
      <CheckRow>{`Show on wall: ${p.showOnWall ? 'Yes' : 'No'}`}</CheckRow>
      <Cta href={p.adminUrl}>Open the admin dashboard</Cta>
    </Layout>
  );
}
