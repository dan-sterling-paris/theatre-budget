import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Spinner } from './components/ui'
import { SignIn } from './features/auth/SignIn'
import { BoxOfficePage } from './features/boxoffice/BoxOfficePage'
import { BuildDeck } from './features/build/BuildDeck'
import { CompanyPage } from './features/company/CompanyPage'
import { SpendPage } from './features/expenses/SpendPage'
import { ExportPage } from './features/export/ExportPage'
import { IncomePage } from './features/income/IncomePage'
import { IncomeSetupDeck } from './features/income/IncomeSetupDeck'
import { MasterListPage } from './features/master/MasterListPage'
import { ReviewPage } from './features/review/ReviewPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { SharedBudgetPage } from './features/share/SharedBudgetPage'
import { SharePage } from './features/share/SharePage'
import { NewShowWizard } from './features/shows/NewShowWizard'
import { ShowLayout } from './features/shows/ShowLayout'
import { ShowOverview } from './features/shows/ShowOverview'
import { ShowSettings } from './features/shows/ShowSettings'
import { ShowsList } from './features/shows/ShowsList'
import { configured, supabase } from './lib/supabase'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const qc = useQueryClient()
  const { pathname } = useLocation()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      if (!s) qc.clear()
    })
    return () => data.subscription.unsubscribe()
  }, [qc])

  // Share links are public: no login needed.
  if (pathname.startsWith('/s/')) {
    return (
      <Routes>
        <Route path="/s/:token" element={<SharedBudgetPage />} />
      </Routes>
    )
  }

  if (!configured) {
    return <div className="p-6 text-sm">Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local.</div>
  }
  if (session === undefined) return <Spinner />
  if (!session) return <SignIn />

  return (
    <Routes>
      <Route path="/" element={<ShowsList />} />
      <Route path="/new" element={<NewShowWizard />} />
      <Route path="/master" element={<MasterListPage />} />
      <Route path="/settings" element={<SettingsPage email={session.user.email} />} />
      <Route path="/show/:showId" element={<ShowLayout />}>
        <Route index element={<ShowOverview />} />
        <Route path="build" element={<BuildDeck />} />
        <Route path="review" element={<ReviewPage />} />
        <Route path="spend" element={<SpendPage />} />
        <Route path="company" element={<CompanyPage />} />
        <Route path="boxoffice" element={<BoxOfficePage />} />
        <Route path="income" element={<IncomePage />} />
        <Route path="income/setup" element={<IncomeSetupDeck />} />
        <Route path="export" element={<ExportPage />} />
        <Route path="share" element={<SharePage />} />
        <Route path="settings" element={<ShowSettings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
