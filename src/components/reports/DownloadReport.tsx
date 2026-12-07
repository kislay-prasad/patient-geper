import { useState } from "react";
import { ApiError, errorMessage } from "../../services/api-client";
import { reports } from "../../services/reports";
import { saveFile } from "../../utils/save-file";

function failure(e: unknown): string {
  if (e instanceof ApiError && e.status === 404) return "The PDF for this report isn't available online. Please ask your hospital for a copy.";
  if (e instanceof ApiError && e.status === 410) return "This report has been withdrawn, so it can't be downloaded. Please contact your hospital.";
  return errorMessage(e);
}

/** The signed report as a PDF. The file goes straight to the patient's device; the portal keeps no copy. */
export function DownloadReport({ reportId, label }: { reportId: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const file = await reports.getDocument(reportId);
      saveFile(file.blob, file.name);
    } catch (e) {
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="btn" onClick={download} disabled={busy} aria-label={label}>
        {busy ? "Preparing your report…" : "Download report (PDF)"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
