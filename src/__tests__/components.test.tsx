import { render, screen } from "@testing-library/react";
import { StageTracker } from "../components/StageTracker";
import type { PortalOrder } from "../types/api";

const base: PortalOrder = { order_id: "o", created_at: "2026-01-01T00:00:00Z", placed_at: null, cancelled_at: null, stages: [] };

describe("StageTracker", () => {
  it("shows a prominent QC failure warning and no success wording", () => {
    render(<StageTracker order={{ ...base, stages: [
      { stage: "order", state: "in_progress" }, { stage: "sample", state: "completed" }, { stage: "qc", state: "failed" },
      { stage: "analysis", state: "not_started" }, { stage: "review", state: "not_started" }, { stage: "report", state: "not_started" }] }} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/did not pass/i);
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.queryByText(/report released/i)).toBeNull();
  });
  it("shows a distinct cancelled notice", () => {
    render(<StageTracker order={{ ...base, cancelled_at: "2026-01-02T00:00:00Z", stages: [{ stage: "order", state: "cancelled" }] }} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/cancelled/i);
  });
  it("does not fabricate stages when none are returned", () => {
    render(<StageTracker order={base} />);
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText(/no progress information/i)).toBeInTheDocument();
  });
});
