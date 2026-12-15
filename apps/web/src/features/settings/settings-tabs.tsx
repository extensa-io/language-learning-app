import { Navigate, type RouteObject } from "react-router";
import { AiAccessTab } from "./ai-access-tab";
import { ProfileTab } from "./profile-tab";

export interface SettingsTab {
  /** Last path segment, so the tab lives at `/settings/<id>`. */
  id: string;
  label: string;
  element: React.ReactNode;
}

/** One list drives the tab bar and the routes; later specs append here. */
export const settingsTabs: readonly SettingsTab[] = [
  { id: "profile", label: "Profile", element: <ProfileTab /> },
  { id: "ai", label: "AI access", element: <AiAccessTab /> },
];

const [firstTab] = settingsTabs;

export const settingsChildRoutes: RouteObject[] = [
  {
    index: true,
    element: <Navigate to={firstTab?.id ?? "profile"} replace />,
  },
  ...settingsTabs.map((tab) => ({
    path: tab.id,
    element: tab.element,
    handle: { tab: tab.id },
  })),
];
