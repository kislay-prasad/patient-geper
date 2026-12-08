import { useState } from "react";
import { ApiError, errorMessage } from "../../services/api-client";
import { reports } from "../../services/reports";
import { saveFile } from "../../utils/save-file";
import { Icon } from "../common/Icon";

function failure(e: unknown): string {
  if (e instanceof ApiError && e.status === 404) return "Your report PDF isn't ready to download yet. It appears here once a clinician at your hospital has approved it. Please contact them if you have been waiting.";
  if (e instanceof ApiError && e.status === 410) return "This report has been withdrawn, so it can't be downloaded. Please contact your hospital.";
  return errorMessage(e);
}

/** The approved patient report as a PDF. The file goes straight to the patient's device; the portal keeps no copy. */
export function DownloadReport({ reportId, label, iconOnly = false }: { reportId: string; label?: string; iconOnly?: boolean }) {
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
    <div className={iconOnly ? "download-icon" : undefined}>
      <button type="button" className={iconOnly ? "round-button" : "btn"} onClick={download} disabled={busy} aria-label={label}>
        {iconOnly ? <Icon name="download" /> : busy ? "Preparing your report…" : "Download report (PDF)"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
