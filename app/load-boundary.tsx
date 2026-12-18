import { Component, type ReactNode } from 'react';

// A missing lazy bundle after a deploy should leave the article usable.
export class LoadBoundary extends Component<{
    children: ReactNode;
    fallback: ReactNode;
}> {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    render() {
        return this.state.failed ? this.props.fallback : this.props.children;
    }
}
