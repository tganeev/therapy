// Граница ошибок: ловит падение рендера и не даёт упасть всему приложению.
// Классовый компонент — требование React к error boundary.

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // В консоль — чтобы ошибка не потерялась при отладке.
    console.error('Ошибка рендера:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="error-boundary">
          <h2>Что-то пошло не так</h2>
          <p>
            Раздел не удалось отобразить. Обновите страницу — данные не потеряны.
          </p>
          <details>
            <summary>Технические детали</summary>
            <pre>{this.state.error.message}</pre>
          </details>
          <div className="actions-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              Обновить страницу
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => this.setState({ error: null })}
            >
              Попробовать снова
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}