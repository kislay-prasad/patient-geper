import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SomaHologram } from "../../src/features/dashboard/SomaHologram";

describe("how long SOMA waits before it leaves", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const shown = (waiting: boolean) => {
    const onClose = vi.fn();
    render(<SomaHologram character="ved" answer={{ say: "", text: "", turn: 1 }} thinking={false} panel={null} showing={false} dim={false}
      booking={waiting} engaged onSpeaking={() => {}} onClose={onClose} />);
    return onClose;
  };

  it("leaves after 30 seconds when nothing is going on", () => {
    const onClose = shown(false);
    act(() => { vi.advanceTimersByTime(30_500); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("waits much longer after asking a question, so the patient has time to answer", () => {
    const onClose = shown(true);
    act(() => { vi.advanceTimersByTime(90_000); });
    expect(onClose).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(31_000); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
