import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt'
import { DataProvider } from './data/DataProvider'
import { AuthProvider } from './features/household/AuthProvider'
import { MealsPage } from './features/meals/MealsPage'
import { PantryPage } from './features/pantry/PantryPage'
import { PlannerPage } from './features/planner/PlannerPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { ToBuyPage } from './features/tobuy/ToBuyPage'
import { AuthGate, HouseholdGate } from './features/household/AuthGate'
import { JoinRoute } from './features/household/JoinRoute'
import { WelcomeScreen } from './features/household/WelcomeScreen'

function HouseholdAppLayout() {
  return (
    <DataProvider>
      <AppLayout />
    </DataProvider>
  )
}

function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <PwaUpdatePrompt />
        <AuthGate>
          <Routes>
            <Route path="join/:code" element={<JoinRoute />} />
            <Route element={<HouseholdGate fallback={<WelcomeScreen />} />}>
              <Route element={<HouseholdAppLayout />}>
                <Route index element={<PlannerPage />} />
                <Route path="meals" element={<MealsPage />} />
                <Route path="pantry" element={<PantryPage />} />
                <Route path="to-buy" element={<ToBuyPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthGate>
      </HashRouter>
    </AuthProvider>
  )
}

export default App
