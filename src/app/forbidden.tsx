import Link from "next/link";

import { MessagePage } from "@/components/common/message-page";
import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <MessagePage
      title="You don't have access to this page"
      description="Ask your administrator if you think you should."
      action={
        <Button render={<Link href="/" />} nativeButton={false}>
          Go to my home page
        </Button>
      }
    />
  );
}
