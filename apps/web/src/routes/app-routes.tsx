import type { RouteObject } from "react-router";
import { AppLayout } from "@/layout/app-layout";
import { HomePage } from "./home";
import { NotFoundPage } from "./not-found";
import { RouteError } from "./route-error";

/** The single route table. */
export const appRoutes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
