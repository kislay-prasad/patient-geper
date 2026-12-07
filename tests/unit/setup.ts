import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom has no modal dialogs or scrolling
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };
window.scrollTo = () => {};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
