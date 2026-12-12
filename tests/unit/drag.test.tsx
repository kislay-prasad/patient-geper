import { render, fireEvent } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { useDraggable } from "../../src/utils/drag";

function Box() {
  const ref = useRef<HTMLDivElement>(null);
  useDraggable(ref, (t) => !!t.closest(".handle"));
  return <div ref={ref} data-testid="box"><span className="handle">grab</span><b>other</b></div>;
}

describe("moving the assistant", () => {
  it("follows the pointer from its handle, and stays put when a tap or a grab elsewhere", () => {
    const { getByTestId, getByText } = render(<Box />);
    const box = getByTestId("box");
    fireEvent.pointerDown(getByText("grab"), { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { clientX: 12, clientY: 12 }); // a tap's wobble
    expect(box.style.left).toBe("");
    fireEvent.pointerMove(window, { clientX: 60, clientY: 50 });
    expect(box.style.left).toBe("50px");
    expect(box.style.top).toBe("40px");
    expect(box.style.right).toBe("auto");
    fireEvent.pointerUp(window);
    fireEvent.pointerMove(window, { clientX: 300, clientY: 300 });
    expect(box.style.left).toBe("50px");
    fireEvent.pointerDown(getByText("other"), { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { clientX: 200, clientY: 200 });
    expect(box.style.left).toBe("50px");
  });
});
