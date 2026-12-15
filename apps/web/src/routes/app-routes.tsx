import { Navigate, type RouteObject } from "react-router";
import { AdminUsersPage } from "@/features/admin/users-page";
import { AdminGuard, AuthGuard } from "@/features/auth/guards";
import { SettingsPage } from "@/features/settings/settings-page";
import { settingsChildRoutes } from "@/features/settings/settings-tabs";
import { LoginPage } from "@/features/auth/login-page";
import { SessionEvents } from "@/features/auth/session-events";
import { AppLayout } from "@/layout/app-layout";
import { HomePage } from "./home";
import { NotFoundPage } from "./not-found";
import { RouteError } from "./route-error";

/** The single route table. */
export const appRoutes: RouteObject[] = [
  {
    element: <SessionEvents />,
    errorElement: <RouteError />,
    children: [
      { path: "login", element: <LoginPage /> },
      {
        element: <AuthGuard />,
        children: [
          {
            element: <AppLayout />,
            errorElement: <RouteError />,
            children: [
              { index: true, element: <HomePage /> },
              {
                path: "settings",
                element: <SettingsPage />,
                children: settingsChildRoutes,
              },
              {
                path: "admin",
                element: <AdminGuard />,
                children: [
                  { index: true, element: <Navigate to="users" replace /> },
                  { path: "users", element: <AdminUsersPage /> },
                  { path: "*", element: <NotFoundPage /> },
                ],
              },
              { path: "*", element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
];
