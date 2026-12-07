import { createSession } from "./auth-context";
import { loadStaffUser } from "./staff";
import { portal } from "./portal";

export const Staff = createSession("staff", loadStaffUser);
export const Patient = createSession("patient", portal.me);
