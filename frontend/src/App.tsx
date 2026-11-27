import { Navigate, Route, Routes } from "react-router-dom";
import { PublicOnly, RequireAuth } from "./features/auth/guards";
import { AppLayout } from "./layouts/AppLayout";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { CalendarPage } from "./pages/CalendarPage";
import { FocusPage } from "./pages/FocusPage";
import { AssistantPage } from "./pages/AssistantPage";
import { DashboardPage } from "./pages/DashboardPage";
import { GeneratePlanPage } from "./pages/GeneratePlanPage";
import { LandingPage } from "./pages/LandingPage";
import { MistakesPage } from "./pages/MistakesPage";
import { NotesPage } from "./pages/NotesPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { RoutinePage } from "./pages/RoutinePage";
import { PlannerDetailPage } from "./pages/PlannerDetailPage";
import { PlannerListPage } from "./pages/PlannerListPage";
import { PlannerPrintPage } from "./pages/PlannerPrintPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SupportPage } from "./pages/SupportPage";
import { SyllabusPage } from "./pages/SyllabusPage";
import { ThemesPage } from "./pages/ThemesPage";
import { WeeklyReviewPage } from "./pages/WeeklyReviewPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route element={<PublicOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        {/* Outside the app layout so the printout has no sidebar or navigation. */}
        <Route path="/planner/:id/print" element={<PlannerPrintPage />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/planner" element={<PlannerListPage />} />
          <Route path="/planner/generate" element={<GeneratePlanPage />} />
          <Route path="/planner/:id" element={<PlannerDetailPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/routine" element={<RoutinePage />} />
          <Route path="/syllabus" element={<SyllabusPage />} />
          <Route path="/reviews" element={<WeeklyReviewPage />} />
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/mistakes" element={<MistakesPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/themes" element={<ThemesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/focus" element={<FocusPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
