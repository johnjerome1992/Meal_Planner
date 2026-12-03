import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { DataProvider } from './data/DataProvider'
import { AuthProvider } from './features/household/AuthProvider'
import { MealsPage } from './features/meals/MealsPage'
import { PantryPage } from './features/pantry/PantryPage'
import { PlannerPage } from './features/planner/PlannerPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { ToBuyPage } from './features/tobuy/ToBuyPage'

function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <HashRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<PlannerPage />} />
              <Route path="meals" element={<MealsPage />} />
              <Route path="pantry" element={<PantryPage />} />
              <Route path="to-buy" element={<ToBuyPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </DataProvider>
    </AuthProvider>
  )
}

export default App
