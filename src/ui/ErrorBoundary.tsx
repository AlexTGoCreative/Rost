import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button, Empty } from './basics'
import { useT } from '@/i18n'

interface Props {
  children: ReactNode
  /** Shown instead of the default message. Return null to show nothing (a sheet that closes itself). */
  fallback?: (retry: () => void) => ReactNode
  /** Called once when something inside throws. */
  onError?: (error: Error) => void
}

/**
 * Keeps a fault in one screen from blanking the whole app. The data is not
 * touched: a screen that fails to draw has not changed anything.
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[rost] screen failed', error, info.componentStack)
    this.props.onError?.(error)
  }

  retry = () => this.setState({ failed: false })

  render() {
    if (!this.state.failed) return this.props.children
    return this.props.fallback ? this.props.fallback(this.retry) : <Failed onRetry={this.retry} />
  }
}

/** The default message: what happened, that the data is safe, and a way forward. */
export function Failed({ onRetry, onBack }: { onRetry: () => void; onBack?: () => void }) {
  const t = useT()
  return (
    <div className="pt-safe absolute inset-0 grid place-items-center bg-bg px-6">
      <div className="w-full">
        <Empty icon="alert" title={t('common.error')} text={t('common.errorText')} />
        <div className="mt-2 flex justify-center gap-3">
          {onBack && (
            <Button variant="secondary" onClick={onBack}>
              {t('common.back')}
            </Button>
          )}
          <Button onClick={onRetry}>{t('common.retry')}</Button>
        </div>
      </div>
    </div>
  )
}
