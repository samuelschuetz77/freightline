import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import { ApiError } from './lib/api'
import { RealtimeProvider } from './realtime/RealtimeProvider'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry a failed request once, so the error state shows up quickly. Never retry a refusal (4xx): it won't change.
      retry: (failureCount, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 1,
      retryDelay: 600,
      staleTime: 5_000,
      refetchOnWindowFocus: true,
      // By default TanStack Query *pauses* requests while the browser thinks it is offline, which would leave a
      // spinner on screen forever. Always try, so a failure becomes the error state with a Retry button.
      networkMode: 'always',
    },
    mutations: { networkMode: 'always' },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <RealtimeProvider>
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
            </RealtimeProvider>
          </AuthProvider>
        </ToastProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
