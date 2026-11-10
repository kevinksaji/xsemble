import type { Metadata } from "next";

import { ForbiddenMessage } from "@/components/common/status-messages";

export const metadata: Metadata = { title: "No access" };

export default function Forbidden() {
  return <ForbiddenMessage main />;
}
