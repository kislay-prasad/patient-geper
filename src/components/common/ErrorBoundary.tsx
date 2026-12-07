import { Component, type ReactNode } from "react";
import { Icon } from "./Icon";

/**
 * A page that fails to load or to draw says so, instead of leaving the screen blank. A page's code is fetched when it is
 * first opened, so this also covers a lost connection and a tab left open across a new release; reloading fetches it again.
 * The error itself is never shown: it means nothing to a patient.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="notice notice-danger" role="alert">
        <Icon name="alert" />
        <div>
          <p className="notice-title">This page couldn't be opened</p>
          <p>Check your connection and reload the page. If it keeps happening, please contact your hospital.</p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>Reload the page</button>
        </div>
      </div>
    );
  }
}
