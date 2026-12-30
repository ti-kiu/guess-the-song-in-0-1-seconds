"use client";

import { usePayState } from "@/lib/use-pay-status";

// The pricing page's one checkout control (the Ad-Free plan's button). It
// renders only once the Worker reports the owner's payment keys bound — until
// then the site shows no checkout control at all (a visitor who opens the
// checkout URL anyway gets the human notice, never a raw error), and the
// moment the keys are bound the same button appears without a new build. A
// visitor who already holds an active Ad-Free purchase sees no buy button.
export default function BuyAdfree({ label, plan }: { label: string; plan: string }) {
  const pay = usePayState();
  if (!pay.loaded || !pay.keysBound || pay.entitled) return null;
  return (
    <a
      className="btn btn-primary plan-cta"
      href={`/api/pay/checkout?plan=${plan}`}
      data-shipsite-checkout
      data-product={plan}
      data-shipsite-cta
      data-shipsite-moment="page"
      data-shipsite-offer={plan}
    >
      {label}
    </a>
  );
}
