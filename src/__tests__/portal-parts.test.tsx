import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PortalConfirm, VersionInfoWarning } from "../pages/portal/parts";
import { progressTone } from "../pages/portal/model";

// Unit tests of isolated components (no network): NOT integration tests.
describe("portal parts", () => {
  it("VersionInfoWarning says so when version information could not be loaded, and offers a retry", () => {
    const retry = vi.fn();
    const { rerender } = render(<VersionInfoWarning failed={false} onRetry={retry} />);
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(<VersionInfoWarning failed onRetry={retry} />);
    expect(screen.getByRole("alert").textContent).toMatch(/version information/i);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });
  it("PortalConfirm is a labelled dialog whose buttons call the right handlers, and cannot be cancelled while busy", () => {
    const ok = vi.fn(), no = vi.fn();
    const { rerender } = render(<PortalConfirm title="Change?" confirmLabel="Do it" onConfirm={ok} onCancel={no}>body</PortalConfirm>);
    expect(screen.getByRole("dialog", { name: "Change?", hidden: true })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Do it", hidden: true })); expect(ok).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancel", hidden: true })); expect(no).toHaveBeenCalledTimes(1);
    rerender(<PortalConfirm title="Change?" confirmLabel="Do it" busy onConfirm={ok} onCancel={no}>body</PortalConfirm>);
    expect((screen.getByRole("button", { name: "Cancel", hidden: true }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("progressTone never draws a failed or cancelled test as success", () => {
    expect(progressTone("info")).toBe("neutral");
    expect(progressTone("bad")).toBe("bad"); expect(progressTone("warn")).toBe("warn"); expect(progressTone("good")).toBe("good");
  });
});
