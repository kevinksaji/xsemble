import { redirect } from "next/navigation";

import { homePathFor, requireUser } from "@/lib/auth/dal";

export default async function Home() {
  redirect(await homePathFor(await requireUser()));
}
