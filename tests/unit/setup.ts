import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { askAgainWhoAnswers } from "../../src/utils/soma-settings";

// jsdom has no modal dialogs or scrolling
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };
window.scrollTo = () => {};

afterEach(() => { askAgainWhoAnswers(); cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); localStorage.clear(); });
