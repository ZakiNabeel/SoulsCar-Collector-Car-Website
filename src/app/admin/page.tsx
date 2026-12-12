import type { Metadata } from "next";
import { adminConfigured, isAdmin } from "@/lib/admin-auth";
import { callScript, listingsEnabled } from "@/lib/listings/script";
import { getFolderImages } from "@/lib/sheets";
import type { LiveCar, PendingListing } from "@/lib/listings/types";
import { AdminClient, LoginForm } from "./_client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Listings admin — SoulCars.pk",
  robots: { index: false, follow: false },
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-5xl w-full px-6 lg:px-10 py-12">
        <div className="eyebrow">SoulCars.pk</div>
        <h1 className="mt-2 font-serif text-4xl">Listings</h1>
        {children}
      </section>
    </main>
  );
}

export default async function AdminPage() {
  if (!adminConfigured() || !listingsEnabled()) {
    return (
      <Shell>
        <p className="mt-6 text-muted-foreground">
          The approval page isn&apos;t set up yet. Add ADMIN_PASSWORD, LISTINGS_SCRIPT_URL and
          LISTINGS_SCRIPT_SECRET to the site&apos;s settings (see docs/auto-listings-setup.md).
        </p>
      </Shell>
    );
  }

  if (!(await isAdmin())) {
    return (
      <Shell>
        <LoginForm />
      </Shell>
    );
  }

  let pending: PendingListing[] = [];
  let live: LiveCar[] = [];
  let loadError = "";
  try {
    const [p, l] = await Promise.all([
      callScript<{ listings: PendingListing[] }>("pending"),
      callScript<{ cars: LiveCar[] }>("live"),
    ]);
    pending = p.listings ?? [];
    live = l.cars ?? [];
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Could not load listings.";
  }

  const photos = Object.fromEntries(
    await Promise.all(
      pending.map(async (p) => [p.id, await getFolderImages(p.car.images_folder)] as const),
    ),
  );

  return (
    <Shell>
      {loadError ? (
        <p className="mt-6 text-red-600">Could not load the sheet: {loadError}</p>
      ) : (
        <AdminClient pending={pending} live={live} photos={photos} />
      )}
    </Shell>
  );
}
