import { portal } from "../../services/portal";
import { useLoad } from "../../components/hooks";
import type { PortalTrendPoint } from "../../types/api";

/**
 * Version edges of the patient's reports (GET /portal/me/trends). A failure is reported (`failed`), never hidden:
 * without these edges a superseded or amended report would look current. A 401 still signs the patient out (api-client).
 */
export function useVersionInfo(): { points: PortalTrendPoint[]; failed: boolean; loading: boolean; reload: () => void } {
  const r = useLoad(() => portal.trends(), []);
  return { points: r.data ?? [], failed: !!r.error, loading: r.loading, reload: r.reload };
}
