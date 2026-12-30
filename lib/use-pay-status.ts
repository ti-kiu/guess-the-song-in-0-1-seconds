"use client";

import { useEffect, useState } from "react";

// One shared read of the payment state, fetched once per page load and shared
// by every consumer (the tools' Ad-Free offer card, the pricing page's buy
// button, the ad slots). /api/pay/status says whether the owner's payment keys
// are bound — until they are, the site shows no checkout control and no offer
// card, and lights both up the moment the keys arrive, without a new build.
// /api/pay/plan then says whether this visitor already holds an active
// Ad-Free purchase (server-checked entitlement), so a buyer never sees an
// offer or an ad again.
export type PayState = {
  loaded: boolean;
  keysBound: boolean;
  entitled: boolean;
};

const IDLE: PayState = { loaded: false, keysBound: false, entitled: false };

let shared: Promise<PayState> | null = null;

function loadPayState(): Promise<PayState> {
  if (!shared) {
    shared = (async () => {
      try {
        const status = await fetch("/api/pay/status", { headers: { accept: "application/json" } });
        if (!status.ok) return { loaded: true, keysBound: false, entitled: false };
        const data = (await status.json().catch(() => null)) as { keysBound?: boolean } | null;
        if (!data?.keysBound) return { loaded: true, keysBound: false, entitled: false };
        try {
          const plan = await fetch("/api/pay/plan", { headers: { accept: "application/json" } });
          const planData = plan.ok ? ((await plan.json().catch(() => null)) as { paid?: boolean } | null) : null;
          return { loaded: true, keysBound: true, entitled: Boolean(planData?.paid) };
        } catch {
          return { loaded: true, keysBound: true, entitled: false };
        }
      } catch {
        return { loaded: true, keysBound: false, entitled: false };
      }
    })();
  }
  return shared;
}

export function usePayState(): PayState {
  const [state, setState] = useState<PayState>(IDLE);
  useEffect(() => {
    let alive = true;
    void loadPayState().then((value) => {
      if (alive) setState(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}
