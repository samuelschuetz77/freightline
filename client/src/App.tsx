import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { RoleGuard } from './components/RoleGuard'
import { ContractPage, FleetPage, LoadBoardPage, OverviewPage } from './lazyPages'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SignupPage } from './pages/SignupPage'

/** A load used to have its own page. Its old address now opens the contract with that load in the inspector. */
function LoadRedirect() {
  const { contractId, loadId } = useParams()
  return <Navigate to={{ pathname: `/contracts/${contractId}`, search: `?load=${loadId}` }} replace />
}

/**
 * Every route in the app. Only /login and /signup are public; everything else sits behind ProtectedRoute.
 * A load is not a route of its own: it opens in the inspector on top of any page, as `?load=<id>`.
 */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/contracts" element={<Navigate to="/" replace />} />
          <Route path="/contracts/:contractId" element={<ContractPage />} />
          <Route path="/contracts/:contractId/loads/:loadId" element={<LoadRedirect />} />

          <Route element={<RoleGuard role="Dispatcher" />}>
            <Route path="/loads" element={<LoadBoardPage />} />
            <Route path="/fleet" element={<FleetPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
