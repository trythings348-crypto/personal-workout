import { Component } from 'react'

// A render error shows this card instead of a black screen. `Reload view` tries the same view again.
export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error(error, info?.componentStack) }
  render() {
    if (!this.state.error) return this.props.children
    return <section className="card" role="alert" style={{ marginTop: 'calc(var(--safe-t) + 16px)' }}><h2>Something went wrong</h2><p>This view could not be shown. Your saved data is not affected.</p>
      <p className="mut small" style={{ overflowWrap: 'anywhere' }}>{String(this.state.error?.message || this.state.error).slice(0, 200)}</p>
      <button className="addx" onClick={() => this.setState({ error: null })}>Reload view</button>{this.props.onExit && <button className="dk" style={{ marginBottom: 8 }} onClick={this.props.onExit}>Leave this view</button>}<button className="dk" onClick={() => window.location.reload()}>Restart app</button></section>
  }
}
