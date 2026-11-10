import type { Metadata } from "next";

import { NotFoundMessage } from "@/components/common/status-messages";

export const metadata: Metadata = { title: "Page not found" };

/** An address that matches no route. Inside the app, `notFound()` uses `(app)/not-found.tsx`. */
export default function NotFound() {
  return <NotFoundMessage main />;
}
