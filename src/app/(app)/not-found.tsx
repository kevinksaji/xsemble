import { NotFoundMessage } from "@/components/common/status-messages";

/** `notFound()` in an app page: shown under the header, so navigation still works. */
export default function AppNotFound() {
  return <NotFoundMessage />;
}
