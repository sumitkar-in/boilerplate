import { Navigate, type RouteObject } from "react-router-dom";
import { OnboardingLayout } from "./components/OnboardingLayout";
import { ChecklistsPage } from "./pages/ChecklistsPage";
import { JourneyPage } from "./pages/JourneyPage";
import { JourneysPage } from "./pages/JourneysPage";
import { LettersPage } from "./pages/LettersPage";
import { MyOnboardingPage } from "./pages/MyOnboardingPage";
import { PoliciesPage } from "./pages/PoliciesPage";
import { ReviewsPage } from "./pages/ReviewsPage";

// Lazy-loaded by core/module-loader.ts, only once the tenant has "onboarding" enabled.
const routes: RouteObject[] = [
  {
    element: <OnboardingLayout />,
    children: [
      { index: true, element: <Navigate to="mine" replace /> },
      { path: "mine", element: <MyOnboardingPage /> },
      { path: "journeys", element: <JourneysPage /> },
      { path: "journeys/:id", element: <JourneyPage /> },
      { path: "checklists", element: <ChecklistsPage /> },
      { path: "letters", element: <LettersPage /> },
      { path: "policies", element: <PoliciesPage /> },
      { path: "reviews", element: <ReviewsPage /> },
    ],
  },
];

export { moduleConfig } from "./module.config";

export default routes;
