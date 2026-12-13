import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import useAuthStore from '@/store/auth'
import { Spinner } from '@/components/ui'

import Login from '@/pages/Login'
import Layout from '@/components/Layout'
import Dashboard from '@/pages/Dashboard'
import Clients from '@/pages/Clients'
import Investments from '@/pages/Investments'
import Loans from '@/pages/Loans'
import Collections from '@/pages/Collections'
import Cash from '@/pages/Cash'
import Advertising from '@/pages/Advertising'
import Settings from '@/pages/Settings'

function ProtectedRoute({ children }) {
  const { user, loading, restoreSession } = useAuthStore()

  useEffect(() => {
    if (!user && !loading) {
      restoreSession()
    }
  }, [user, loading, restoreSession])

  if (loading && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-hpa-slate-2">
        <Spinner size={24} />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="clients" element={<Clients />} />
          <Route path="investments" element={<Investments />} />
          <Route path="loans" element={<Loans />} />
          <Route path="cartera" element={<Loans />} />
          <Route path="collections" element={<Collections />} />
          <Route path="cash" element={<Cash />} />
          <Route path="advertising" element={<Advertising />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
