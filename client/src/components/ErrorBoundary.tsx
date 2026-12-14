import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}
interface State {
  failed: boolean
}

/**
 * The last safety net. If a page crashes while rendering (or its code can't be downloaded), show a plain
 * message with a way out instead of a blank screen.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('A page failed to render:', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="card mx-auto my-16 max-w-md px-6 py-10 text-center">
        <p className="text-[15px] font-semibold text-ink">This page couldn't be shown</p>
        <p className="mt-1 text-sm text-ink-2">Something went wrong while loading it. Check your connection, then reload.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-accent px-[18px] text-sm font-medium text-on-accent hover:opacity-90"
        >
          Reload page
        </button>
      </div>
    )
  }
}
