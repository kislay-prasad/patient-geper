import { createSession } from "./auth-context";
import { staffAuth } from "./staff";
import { portal } from "./portal";

export const Staff = createSession("staff", staffAuth.me);
export const Patient = createSession("patient", portal.me);
