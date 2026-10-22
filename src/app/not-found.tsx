import Link from "next/link";

import { MessagePage } from "@/components/common/message-page";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <MessagePage
      title="Not found"
      description="This page doesn't exist, or you don't have access to it."
      action={
        <Button render={<Link href="/" />} nativeButton={false}>
          Go to my home page
        </Button>
      }
    />
  );
}
