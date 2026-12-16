import { Navigate, type RouteObject } from "react-router";
import { AdminUsersPage } from "@/features/admin/users-page";
import { AdminGuard, AuthGuard } from "@/features/auth/guards";
import { LearnLayout } from "@/features/learn/learn-layout";
import { LearnRedirect } from "@/features/learn/learn-redirect";
import { ProgressPage } from "@/features/learn/progress-page";
import { ReviewPage } from "@/features/learn/review-session";
import { LibraryPage } from "@/features/library/library-page";
import { LibraryRedirect } from "@/features/library/library-redirect";
import { ReaderPage } from "@/features/reader/reader-page";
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
                path: "learn",
                children: [
                  { index: true, element: <LearnRedirect /> },
                  {
                    path: ":lang",
                    element: <LearnLayout />,
                    children: [
                      {
                        index: true,
                        element: <Navigate to="review" replace />,
                      },
                      { path: "review", element: <ReviewPage /> },
                      { path: "progress", element: <ProgressPage /> },
                      { path: "library", element: <LibraryPage /> },
                      { path: "read/:id", element: <ReaderPage /> },
                      { path: "*", element: <NotFoundPage /> },
                    ],
                  },
                  { path: "*", element: <NotFoundPage /> },
                ],
              },
              { path: "library", element: <LibraryRedirect /> },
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
