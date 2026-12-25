"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

type Status = { kind: "idle" | "busy" | "ok" | "err"; text: string };

/** The contact form: the platform's data-shipsite-contact contract (email +
 * message fields, a status line) posting to the site's own Worker. */
export default function ContactForm({ strings }: { strings: UiStrings }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status.kind === "busy") return;
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();
    if (!trimmedEmail || !trimmedMessage) {
      setStatus({ kind: "err", text: strings.statusEmpty });
      const missing = document.getElementById(trimmedEmail ? "contact-message" : "contact-email");
      missing?.focus();
      return;
    }
    setStatus({ kind: "busy", text: strings.sending });
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ "message-email": trimmedEmail, "message-body": trimmedMessage }),
      });
      if (res.ok) {
        setStatus({ kind: "ok", text: strings.statusOk.replace("{email}", trimmedEmail) });
        setMessage("");
        setEmail("");
      } else {
        setStatus({ kind: "err", text: strings.statusErr });
      }
    } catch {
      setStatus({ kind: "err", text: strings.statusErr });
    }
  }

  const statusClass =
    status.kind === "ok"
      ? "status-line status-ok"
      : status.kind === "err"
        ? "status-line status-err"
        : "status-line";

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={submit} noValidate>
      <div>
        <label className="field-label" htmlFor="contact-email">
          {strings.emailLabel}
        </label>
        <input
          id="contact-email"
          name="email"
          type="email"
          className="field"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div>
        <label className="field-label" htmlFor="contact-message">
          {strings.messageLabel}
        </label>
        <textarea
          id="contact-message"
          name="message"
          className="field"
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
        />
      </div>
      <button type="submit" className="btn btn-primary" aria-busy={status.kind === "busy" || undefined}>
        {status.kind === "busy" ? strings.sending : strings.send}
      </button>
      <p className={statusClass} data-shipsite-status role="status" aria-live="polite">
        {status.text}
      </p>
    </form>
  );
}
