/**
 * What stands in when a part of the page cannot be drawn. A screen is a file of its own, loaded when it opens: a page
 * left open while the app was updated asks for a file that is gone, and without this the whole page goes blank.
 */
import { Component, type ReactNode } from "react";

export class Catch extends Component<{ instead: ReactNode; onCaught?: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(): void {
    this.props.onCaught?.();
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.instead : this.props.children;
  }
}
