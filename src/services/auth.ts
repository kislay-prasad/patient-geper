import { api, ApiError } from "./api-client";
import type { OrganisationChoice } from "../types/api";

export type LoginResult = { kind: "signed_in" } | { kind: "choose"; organisations: OrganisationChoice[] };

export const auth = {
  /** E-mail and password. `orgId` is only ever one the server offered after it had proven the password. */
  async login(email: string, password: string, orgId?: string): Promise<LoginResult> {
    try {
      await api("/portal/login", {
        method: "POST",
        body: { email: email.trim(), password, ...(orgId ? { org_id: orgId } : {}) },
        expectUnauthorized: true,
      });
      return { kind: "signed_in" };
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.detail === "organisation_choice_required") {
        return { kind: "choose", organisations: (e.body as { organisations: OrganisationChoice[] }).organisations };
      }
      throw e;
    }
  },
  logout: () => api("/portal/logout", { method: "POST", expectUnauthorized: true }),
  /** A successful change ends the session: the patient signs in again. */
  changePassword: (current_password: string, new_password: string) =>
    api("/portal/password", { method: "POST", body: { current_password, new_password }, expectUnauthorized: true }),
};
