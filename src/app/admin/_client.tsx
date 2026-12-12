"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui-bits";
import { waMeLink } from "@/lib/whatsapp";
import type { CarField, CarRow, LiveCar, PendingListing } from "@/lib/listings/types";

const inputClass =
  "mt-1 block w-full border border-border bg-background px-3 h-11 text-sm focus:outline-none focus:border-foreground";

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(json.error || "Something went wrong.");
  return json;
}

export function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="mt-8 max-w-sm space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await post("/api/admin/login", { password });
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Login failed.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="block">
        <span className="eyebrow text-sm">Password</span>
        <input
          type="password"
          autoComplete="current-password"
          className={inputClass}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={busy}>
        {busy ? "Checking…" : "Log in"}
      </Button>
    </form>
  );
}

const EDITABLE: { field: CarField; label: string; wide?: boolean; textarea?: boolean }[] = [
  { field: "name", label: "Name" },
  { field: "year", label: "Year" },
  { field: "price", label: "Price (e.g. PKR 4.85 Cr)" },
  { field: "spec", label: "One-line summary" },
  { field: "mileage", label: "Mileage" },
  { field: "engine", label: "Engine" },
  { field: "transmission", label: "Transmission" },
  { field: "color", label: "Colour" },
  { field: "condition", label: "Condition" },
  { field: "location", label: "Location" },
  { field: "description", label: "Description", wide: true, textarea: true },
];

type Notice = { text: string; waLink?: string; waLabel?: string };

function PendingCard({
  listing,
  photos,
  onDone,
}: {
  listing: PendingListing;
  photos: string[];
  onDone: (n: Notice) => void;
}) {
  const [car, setCar] = useState<CarRow>(listing.car);
  const [notify, setNotify] = useState(Boolean(listing.sellerEmail));
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const firstName = listing.sellerName.split(" ")[0] || "there";

  const set =
    (f: CarField) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setCar((c) => ({ ...c, [f]: e.target.value }));

  const run = async (action: "approve" | "reject") => {
    setBusy(true);
    setError("");
    try {
      const res = await post("/api/admin/review", {
        action,
        id: listing.id,
        car,
        reason,
        notifySeller: notify,
        sellerEmail: listing.sellerEmail,
        sellerName: listing.sellerName,
      });
      const live = action === "approve";
      const msg = live
        ? `Hi ${firstName}, your ${car.year} ${car.name} is now live on SoulCars.pk. We'll be in touch when buyers ask about it.`
        : `Hi ${firstName}, thank you for sending your car to SoulCars.pk. We can't list it at the moment${reason ? `: ${reason}` : "."}`;
      onDone({
        text: `${car.year} ${car.name} ${live ? "is live on the site" : "was rejected"}.${
          res.emailed ? " The seller was emailed." : ""
        }`,
        waLink: waMeLink(listing.sellerPhone, msg),
        waLabel: `Tell ${firstName} on WhatsApp`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const sellerWa = waMeLink(
    listing.sellerPhone,
    `Hi ${firstName}, this is SoulCars.pk about your ${car.year} ${car.name}.`,
  );

  return (
    <article className="border border-border p-6 space-y-5">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-serif text-2xl">
          {car.year} {car.name}
        </h2>
        <span className="text-xs text-muted-foreground">
          Sent {new Date(listing.submittedAt).toLocaleString("en-PK")}
        </span>
      </header>

      {photos.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((src) => (
            <a key={src} href={src} target="_blank" rel="noreferrer" className="flex-shrink-0">
              <img src={src} alt="" className="h-28 w-40 object-cover border border-border" />
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No photos saved. Ask the seller to send them, then put them in a Cloudinary folder and
          fill the folder name below.
        </p>
      )}

      <div className="text-sm space-y-1">
        <p>
          <span className="text-muted-foreground">Seller:</span> {listing.sellerName} ·{" "}
          {listing.sellerPhone}
          {listing.sellerEmail ? ` · ${listing.sellerEmail}` : ""}
          {sellerWa && (
            <>
              {" · "}
              <a href={sellerWa} target="_blank" rel="noreferrer" className="underline">
                WhatsApp
              </a>
            </>
          )}
        </p>
        {listing.notes && (
          <p>
            <span className="text-muted-foreground">Seller notes:</span> {listing.notes}
          </p>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        {EDITABLE.map(({ field, label, wide, textarea }) => (
          <label key={field} className={`block ${wide ? "sm:col-span-2" : ""}`}>
            <span className="eyebrow text-xs">{label}</span>
            {textarea ? (
              <textarea
                rows={4}
                className={`${inputClass} h-auto py-2`}
                value={car[field]}
                onChange={set(field)}
              />
            ) : (
              <input className={inputClass} value={car[field]} onChange={set(field)} />
            )}
          </label>
        ))}
        <label className="block">
          <span className="eyebrow text-xs">Section</span>
          <select className={inputClass} value={car.category} onChange={set("category")}>
            <option value="">Collector Cars</option>
            <option value="Daily Driver">Daily Drivers</option>
          </select>
        </label>
        <label className="block">
          <span className="eyebrow text-xs">Cloudinary folder</span>
          <input className={inputClass} value={car.images_folder} onChange={set("images_folder")} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={car.featured === "TRUE"}
            onChange={(e) => setCar((c) => ({ ...c, featured: e.target.checked ? "TRUE" : "" }))}
          />
          Featured
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={notify}
            disabled={!listing.sellerEmail}
            onChange={(e) => setNotify(e.target.checked)}
          />
          Email the seller about my decision
        </label>
      </div>

      {rejecting && (
        <label className="block">
          <span className="eyebrow text-xs">Reason (shown to the seller if emailed)</span>
          <textarea
            rows={3}
            className={`${inputClass} h-auto py-2`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-3">
        {!rejecting ? (
          <>
            <Button type="button" disabled={busy} onClick={() => run("approve")}>
              {busy ? "Saving…" : "Approve and publish"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setRejecting(true)}
            >
              Reject
            </Button>
          </>
        ) : (
          <>
            <Button type="button" disabled={busy} onClick={() => run("reject")}>
              {busy ? "Saving…" : "Confirm reject"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setRejecting(false)}
            >
              Cancel
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

function LiveList({ cars, onDone }: { cars: LiveCar[]; onDone: (n: Notice) => void }) {
  const [busySlug, setBusySlug] = useState("");
  const [error, setError] = useState("");
  if (!cars.length)
    return <p className="mt-4 text-sm text-muted-foreground">No cars on the site.</p>;
  return (
    <div className="mt-4 divide-y divide-border border border-border">
      {error && <p className="p-3 text-sm text-red-600">{error}</p>}
      {cars.map((c, i) => (
        <div key={`${c.slug}-${i}`} className="flex items-center justify-between gap-4 p-3">
          <div className="text-sm">
            <span className="font-medium">
              {c.year} {c.name}
            </span>
            <span className="text-muted-foreground"> · {c.price}</span>
          </div>
          <button
            type="button"
            disabled={busySlug === c.slug}
            className="text-sm underline disabled:opacity-40"
            onClick={async () => {
              if (!confirm(`Mark ${c.year} ${c.name} as sold and take it off the site?`)) return;
              setBusySlug(c.slug);
              setError("");
              try {
                await post("/api/admin/review", { action: "sold", slug: c.slug, name: c.name });
                onDone({
                  text: `${c.year} ${c.name} is marked sold and off the site. Its row is kept in the Sold tab.`,
                });
              } catch (err) {
                setError(err instanceof Error ? err.message : "Something went wrong.");
              } finally {
                setBusySlug("");
              }
            }}
          >
            {busySlug === c.slug ? "Saving…" : "Mark sold"}
          </button>
        </div>
      ))}
    </div>
  );
}

export function AdminClient({
  pending,
  live,
  photos,
}: {
  pending: PendingListing[];
  live: LiveCar[];
  photos: Record<string, string[]>;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<Notice | null>(null);
  const done = (n: Notice) => {
    setNotice(n);
    router.refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mt-8 space-y-10">
      <div className="flex justify-end">
        <button
          type="button"
          className="text-sm underline text-muted-foreground"
          onClick={async () => {
            await post("/api/admin/logout", {});
            router.refresh();
          }}
        >
          Log out
        </button>
      </div>

      {notice && (
        <div className="border border-foreground p-4 text-sm flex flex-wrap items-center gap-4">
          <span>{notice.text}</span>
          {notice.waLink && (
            <a href={notice.waLink} target="_blank" rel="noreferrer" className="underline">
              {notice.waLabel}
            </a>
          )}
        </div>
      )}

      <section>
        <h2 className="eyebrow">Waiting for approval ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Nothing waiting. New cars from the Sell a Car form show up here.
          </p>
        ) : (
          <div className="mt-4 space-y-6">
            {pending.map((l) => (
              <PendingCard key={l.id} listing={l} photos={photos[l.id] ?? []} onDone={done} />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="eyebrow">On the site ({live.length})</h2>
        <LiveList cars={live} onDone={done} />
      </section>
    </div>
  );
}
