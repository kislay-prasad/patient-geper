import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../../src/components/common/ErrorBoundary";

function Broken(): never {
  throw new Error("module failed to load: synthetic detail");
}

describe("a page that fails", () => {
  it("says so and offers a reload, without showing the error", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {}); // React reports what a boundary caught
    render(<ErrorBoundary><Broken /></ErrorBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent("This page couldn't be opened");
    expect(screen.getByRole("button", { name: "Reload the page" })).toBeInTheDocument();
    expect(screen.queryByText(/synthetic detail/)).toBeNull();
    quiet.mockRestore();
  });
});
