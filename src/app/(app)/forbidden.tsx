import { ForbiddenMessage } from "@/components/common/status-messages";

/** `forbidden()` from a role guard in an app page: shown under the header. */
export default function AppForbidden() {
  return <ForbiddenMessage />;
}
