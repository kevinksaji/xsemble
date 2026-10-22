import { AppHeader } from "@/components/layout/app-header";
import { requireUser } from "@/lib/auth/dal";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Pages run their own role guards; this only ensures someone is signed in.
  const user = await requireUser();
  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        {children}
      </main>
    </>
  );
}
