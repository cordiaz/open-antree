import Link from "next/link";
import { notFound } from "next/navigation";
import { api, orNull } from "@/lib/api";
import { formatHours } from "@/lib/labels";
import { QueueClient } from "./queue-client";
import { ResumeTicket } from "./resume-ticket";

export default async function QueuePage({
  params,
  searchParams,
}: PageProps<"/[tenant]/queue">) {
  const { tenant: slug } = await params;
  const { branch: branchParam } = await searchParams;
  const tenant = await orNull(api.tenant(slug));
  if (!tenant) {
    notFound();
  }
  // With several branches the customer picks one first; ?branch= links
  // straight to one (e.g. from a QR code at that location).
  const branch = tenant.branches.find((b) => b.id === branchParam);
  const choosing = !branch && tenant.branches.length > 1;
  const queue = choosing ? null : await orNull(api.queue(slug, branch?.id));
  if (!choosing && !queue) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-lg">
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <div className="text-center">
            <p className="text-sm font-medium text-blue-600">OPEN ANTREE</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              {tenant.name}
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              {queue ? `${queue.branch.name} · ` : ""}Ambil nomor antrian
              secara online
            </p>
            {queue?.branch.hours && queue.branch.open && (
              <p className="mt-1 text-sm text-slate-500">
                Buka {formatHours(queue.branch.hours, tenant.timezone)}
              </p>
            )}
            {queue && tenant.branches.length > 1 && (
              <Link
                href={`/${slug}/queue`}
                className="mt-1 inline-block text-sm text-blue-600 hover:underline"
              >
                Ganti cabang
              </Link>
            )}
          </div>

          {queue ? (
            // Keyed so switching branches starts from that branch's data.
            <QueueClient
              key={queue.branch.id}
              slug={slug}
              initialQueue={queue}
              whatsapp={tenant.whatsapp}
              retentionDays={tenant.customerDataRetentionDays}
              timezone={tenant.timezone}
            />
          ) : (
            <div className="mt-6">
              <ResumeTicket
                slug={slug}
                branches={tenant.branches.map((b) => ({
                  id: b.id,
                  name: b.name,
                  serviceIds: b.services.map((s) => s.id),
                }))}
              />
              <h2 className="font-semibold text-slate-900">Pilih cabang</h2>
              <div className="mt-3 space-y-3">
                {tenant.branches.map((b) => (
                  <Link
                    key={b.id}
                    href={`/${slug}/queue?branch=${b.id}`}
                    className="block rounded-xl border border-slate-200 px-4 py-3 hover:border-blue-500 hover:bg-blue-50"
                  >
                    <span className="font-semibold text-slate-900">
                      {b.name}
                    </span>
                    {b.address && (
                      <span className="mt-0.5 block text-sm text-slate-500">
                        {b.address}
                      </span>
                    )}
                    {b.hours && (
                      <span
                        className={`mt-0.5 block text-sm ${b.open ? "text-slate-500" : "text-amber-700"}`}
                      >
                        {b.open ? "Buka" : "Tutup · buka"}{" "}
                        {formatHours(b.hours, tenant.timezone)}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">
          <Link href="/privacy" className="hover:underline">
            Kebijakan privasi
          </Link>
        </p>
      </div>
    </main>
  );
}
