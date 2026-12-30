"use client";

import { useEffect, useRef } from "react";

import { usePayState } from "@/lib/use-pay-status";

/**
 * One AdSense slot. The owner's AdSense client id arrives at build time as
 * NEXT_PUBLIC_ADSENSE_CLIENT; with none connected the slot renders nothing —
 * no reserved box, no placeholder records. The network loader is attached
 * from an effect; a raw <script> element is never authored in JSX.
 */
export default function AdSlot({
  client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT,
  slot,
  label,
}: {
  client?: string;
  slot?: string;
  label?: string;
}) {
  const insRef = useRef<HTMLModElement | null>(null);
  const pay = usePayState();

  useEffect(() => {
    if (!client) return;
    const src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    if (!document.querySelector(`script[src="${src}"]`)) {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.crossOrigin = "anonymous";
      document.head.appendChild(s);
    }
    const timer = window.setInterval(() => {
      try {
        const w = window as unknown as { adsbygoogle?: unknown[] };
        w.adsbygoogle = w.adsbygoogle ?? [];
        w.adsbygoogle.push({});
      } catch {
        /* the network script has not answered yet; the next tick retries */
      }
      window.clearInterval(timer);
    }, 400);
    return () => window.clearInterval(timer);
  }, [client]);

  // A visitor with an active Ad-Free purchase (server-checked entitlement) is
  // never shown an ad slot — the purchase's promise, checked per page load.
  if (!client || pay.entitled) return null;

  return (
    <aside className="ad-slot" aria-label={label ?? "Advertisement"}>
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
