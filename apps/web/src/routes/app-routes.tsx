import type { RouteObject } from "react-router";
import { AdminGuard, AuthGuard } from "@/features/auth/guards";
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
                path: "admin",
                element: <AdminGuard />,
                children: [{ path: "*", element: <NotFoundPage /> }],
              },
              { path: "*", element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
];
