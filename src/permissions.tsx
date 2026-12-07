import type { ReactNode } from "react";
import { Staff } from "./services/sessions";
import { Notice } from "./components/ui";

// Role-aware UI. These helpers only decide what to SHOW. The backend enforces every permission and a forged
// or stale client list gains nothing: an unpermitted call is still a 403.

export const ROLES = ["Orderer", "Lab technician", "Interpreter", "Approver", "Administrator", "Auditor", "Legal and Privacy"] as const;

/** `can(cap)` is true when the backend said so. When the backend does not report roles (accessKnown=false) nothing is hidden. */
export function usePermissions() {
  const { user } = Staff.useSession();
  const known = !!user?.accessKnown;
  const caps = new Set(user?.capabilities ?? []);
  const can = (...wanted: string[]) => !known || wanted.some((c) => caps.has(c));
  return { can, known, roles: user?.roles ?? [], user };
}

export function Forbidden({ need }: { need?: string }) {
  return (
    <Notice tone="warn" title="Not available for your role.">
      Your account does not have access to this area{need ? ` (${need})` : ""}. If you think this is wrong, ask your organisation's Administrator.
    </Notice>
  );
}

/** Route-level guard: renders children only if the backend says the caller holds one of the capabilities. */
export function RequireCapability({ any, children }: { any: string[]; children: ReactNode }) {
  const { can } = usePermissions();
  return can(...any) ? <>{children}</> : <Forbidden need={any.join(" or ")} />;
}

/** Inline guard for action buttons / sections. */
export function Can({ any, children }: { any: string[]; children: ReactNode }) {
  const { can } = usePermissions();
  return can(...any) ? <>{children}</> : null;
}
