"use client";

// The pricing page's one Ad-Free plan slot. The site launches free first:
// sign-in and checkout are deferred, so there is nothing to buy today — the
// plan stays on the pricing page as a plain "Coming soon" note (never a
// button, never a checkout control). When payments are turned on in a later
// change, this renders the checkout link once the Worker reports the keys
// bound and the visitor holds no active Ad-Free purchase.
export default function BuyAdfree({ label }: { label: string; plan: string }) {
  void label;
  return (
    <span className="plan-cta soon-line">Coming soon</span>
  );
}
