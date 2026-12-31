import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react'

type BoundaryProps = { children: ReactNode; onClose?: () => void }
type BoundaryState = { failed: boolean }

class ChunkErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false }

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true }
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error('Could not load this workspace.', error)
  }

  render() {
    if (this.state.failed) {
      return (
        <section className="deferred-error" role="alert">
          <h2>This workspace could not load</h2>
          <p>Check your connection and try again.</p>
          <div className="deferred-actions">
            <button type="button" onClick={() => window.location.reload()}>
              Try again
            </button>
            {this.props.onClose && (
              <button type="button" className="deferred-secondary" onClick={this.props.onClose}>
                Back to graph
              </button>
            )}
          </div>
        </section>
      )
    }
    return this.props.children
  }
}

export function DeferredScreen({ children, onClose }: BoundaryProps) {
  return (
    <ChunkErrorBoundary onClose={onClose}>
      <Suspense
        fallback={
          <div className="deferred-loading" role="status" aria-live="polite">
            Loading workspace…
          </div>
        }
      >
        {children}
      </Suspense>
    </ChunkErrorBoundary>
  )
}
