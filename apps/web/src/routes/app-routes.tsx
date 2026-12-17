import { Navigate, type RouteObject } from "react-router";
import { AdminGuard, AuthGuard } from "@/features/auth/guards";
import { LearnLayout } from "@/features/learn/learn-layout";
import { LearnRedirect } from "@/features/learn/learn-redirect";
import { LibraryRedirect } from "@/features/library/library-redirect";
import { SettingsPage } from "@/features/settings/settings-page";
import { settingsChildRoutes } from "@/features/settings/settings-tabs";
import { SessionEvents } from "@/features/auth/session-events";
import { AppLayout } from "@/layout/app-layout";
import { HomePage } from "./home";
import { NotFoundPage } from "./not-found";
import { RouteError } from "./route-error";

/** Each page loads as its own chunk the first time its route is visited. */
const lazyPage = (
  load: () => Promise<Record<string, unknown>>,
  name: string,
): NonNullable<RouteObject["lazy"]> => {
  return async () => {
    const module = await load();
    const Component = module[name];
    if (typeof Component !== "function") {
      throw new Error(`Missing page export ${name}`);
    }
    return { Component: Component as React.ComponentType };
  };
};

/** The single route table. */
export const appRoutes: RouteObject[] = [
  {
    element: <SessionEvents />,
    errorElement: <RouteError />,
    children: [
      {
        path: "login",
        lazy: lazyPage(() => import("@/features/auth/login-page"), "LoginPage"),
      },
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
                      {
                        path: "review",
                        lazy: lazyPage(
                          () => import("@/features/learn/review-session"),
                          "ReviewPage",
                        ),
                      },
                      {
                        path: "progress",
                        lazy: lazyPage(
                          () => import("@/features/learn/progress-page"),
                          "ProgressPage",
                        ),
                      },
                      {
                        path: "library",
                        lazy: lazyPage(
                          () => import("@/features/library/library-page"),
                          "LibraryPage",
                        ),
                      },
                      {
                        path: "read/:id",
                        lazy: lazyPage(
                          () => import("@/features/reader/reader-page"),
                          "ReaderPage",
                        ),
                      },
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
                  {
                    path: "users",
                    lazy: lazyPage(
                      () => import("@/features/admin/users-page"),
                      "AdminUsersPage",
                    ),
                  },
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
