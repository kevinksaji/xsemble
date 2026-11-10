import Link from "next/link";

import { MessagePage } from "@/components/common/message-page";
import { Button } from "@/components/ui/button";

/** A page or record that does not exist, or that the user may not know exists. */
export function NotFoundMessage({ main = false }: { main?: boolean }) {
  return (
    <MessagePage
      main={main}
      title="Page not found"
      description="It may have been deleted, or the link may be wrong. Check the address, or go to your home page."
      action={
        <Button render={<Link href="/" />} nativeButton={false}>
          Go to my home page
        </Button>
      }
    />
  );
}

/** A page the user's role does not allow (`forbidden()` in the DAL). */
export function ForbiddenMessage({ main = false }: { main?: boolean }) {
  return (
    <MessagePage
      main={main}
      title="You do not have access to this page"
      description="Ask your administrator if you need access."
      action={
        <Button render={<Link href="/" />} nativeButton={false}>
          Go to my home page
        </Button>
      }
    />
  );
}
