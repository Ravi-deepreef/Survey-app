import { Navigate, Route, Routes } from 'react-router'
import { RequireAuth } from '@/auth/RequireAuth'
import { AppLayout } from '@/components/layout/AppLayout'
import AnalysisPanel from '@/features/analysis/AnalysisPanel'
import ChangePasswordPage from '@/features/auth/ChangePasswordPage'
import LoginPage from '@/features/auth/LoginPage'
import ResultsPage from '@/features/results/ResultsPage'
import SettingsPage from '@/features/settings/SettingsPage'
import SurveyBuilderPage from '@/features/surveys/SurveyBuilderPage'
import SurveysPage from '@/features/surveys/SurveysPage'
import SurveyorsPage from '@/features/surveyors/SurveyorsPage'

/**
 * Every route in the web app (TASKS.md §1 shared touch point 1).
 * Frozen after W1: feature PRs fill the page files, not this list.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/surveys" replace />} />
          <Route path="/surveys" element={<SurveysPage />} />
          <Route path="/surveys/:surveyId" element={<SurveyBuilderPage />} />
          <Route path="/surveyors" element={<SurveyorsPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/results/:surveyId" element={<ResultsPage />} />
          <Route path="/results/:surveyId/analysis" element={<AnalysisPanel />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
