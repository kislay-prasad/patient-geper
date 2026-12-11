import { useEffect, useState } from "react";
import { api } from "../../services/api-client";

// "Continue with Google / Microsoft". The buttons are plain links: the backend sends the browser to the provider and
// back, and this page never sees a password or a token. Only what this deployment has set up is offered, so where
// nothing is set up (or the backend does not know these addresses) nothing is shown.
const PROVIDERS = {
  google: {
    label: "Continue with Google",
    logo: (
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false">
        <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
        <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08z" />
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
      </svg>
    ),
  },
  microsoft: {
    label: "Continue with Microsoft (Outlook)",
    logo: (
      <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false">
        <path fill="#F25022" d="M0 0h8.5v8.5H0z" />
        <path fill="#7FBA00" d="M9.5 0H18v8.5H9.5z" />
        <path fill="#00A4EF" d="M0 9.5h8.5V18H0z" />
        <path fill="#FFB900" d="M9.5 9.5H18V18H9.5z" />
      </svg>
    ),
  },
} as const;

type Name = keyof typeof PROVIDERS;
const known = (name: unknown): name is Name => typeof name === "string" && Object.prototype.hasOwnProperty.call(PROVIDERS, name);

export function ProviderSignIn() {
  const [offered, setOffered] = useState<Name[]>([]);

  useEffect(() => {
    let gone = false;
    api<{ providers?: unknown[] }>("/portal/oauth/providers", { expectUnauthorized: true })
      .then((answer) => { if (!gone) setOffered((answer?.providers ?? []).filter(known)); })
      .catch(() => {}); // the password form works either way
    return () => { gone = true; };
  }, []);

  if (!offered.length) return null;
  return (
    <div className="provider-signin">
      <p className="provider-or"><span>or</span></p>
      {offered.map((name) => (
        <a key={name} className="provider-button" href={`/portal/oauth/${name}/start`}>
          {PROVIDERS[name].logo}
          {PROVIDERS[name].label}
        </a>
      ))}
      <p className="provider-note">Use the email address your hospital has for you.</p>
    </div>
  );
}
