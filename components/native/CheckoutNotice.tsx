"use client";

import { useEffect, useState } from "react";

// Checkout returns here with ?checkout=not-connected when the Ad-Free button
// was pressed while the owner has not connected payment keys. The notice is
// the honest explanation a visitor gets instead of a raw JSON error.
export default function CheckoutNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "not-connected") setShow(true);
  }, []);

  if (!show) return null;

  return (
    <aside className="checkout-notice" role="status">
      <strong>Checkout isn&rsquo;t connected yet.</strong>{" "}
      <p>
        The ad-free purchase can&rsquo;t complete right now because payment isn&rsquo;t set
        up on this site yet. Nothing was charged, and the whole game stays free
        (with ads) meanwhile. You can try the buy button again later.
      </p>
    </aside>
  );
}
