import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { api, orNull } from "@/lib/api";
import { formatHours } from "@/lib/labels";
import { requireUser, serverApi } from "@/lib/server-api";
import { PosterActions } from "./poster-actions";

// The site's public address for the QR code: WEB_ORIGIN in production,
// otherwise the address this page was opened at.
async function publicOrigin() {
  const configured = process.env.WEB_ORIGIN?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

// A printable A4 poster for the counter or the door: customers scan it to
// open this branch's queue page.
export default async function PosterPage({
  params,
}: PageProps<"/[tenant]/admin/branches/[branchId]/poster">) {
  const { tenant: slug, branchId } = await params;
  const tenant = await orNull(api.tenant(slug));
  if (!tenant) {
    notFound();
  }
  await requireUser(slug, `/${slug}/admin/branches/${branchId}/poster`, [
    "admin",
  ]);
  const branch = (await (await serverApi()).admin.branches(slug)).find(
    (b) => b.id === branchId,
  );
  if (!branch) {
    notFound();
  }

  // With one branch the plain queue link is enough: a shorter link makes a
  // coarser QR code that scans more easily. Customers who type it in from
  // the poster get the plain link either way (the branch picker, if any).
  const origin = await publicOrigin();
  const queueUrl = `${origin}/${slug}/queue`;
  const single =
    tenant.branches.length === 1 && tenant.branches[0].id === branch.id;
  const url = single ? queueUrl : `${queueUrl}?branch=${branch.id}`;
  const qr = await QRCode.toString(url, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
  });
  const hours =
    branch.opensAt && branch.closesAt
      ? formatHours(
          { opensAt: branch.opensAt, closesAt: branch.closesAt },
          tenant.timezone,
        )
      : null;

  return (
    <div>
      <style>{`@page { size: A4 portrait; margin: 0; }`}</style>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <Link
            href={`/${slug}/admin/branches`}
            className="text-sm text-blue-600 hover:underline"
          >
            ← Cabang
          </Link>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            Poster QR · {branch.name}
          </h2>
          <p className="text-sm text-slate-500">
            Cetak di kertas A4 dan tempel di meja kasir atau pintu masuk.
          </p>
        </div>
        <PosterActions url={url} />
      </div>
      {!branch.isActive && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900 print:hidden">
          Cabang ini sedang nonaktif, jadi pelanggan belum bisa mengambil nomor
          lewat QR ini.
        </p>
      )}

      {/* A4 sheet: 210 × 297 mm. */}
      <article className="@container mx-auto flex aspect-[210/297] w-full max-w-[210mm] flex-col items-center justify-between bg-white px-[8%] py-[9%] text-center shadow-lg print:h-[297mm] print:w-[210mm] print:max-w-none print:shadow-none">
        <header>
          <h1 className="text-[7cqw] font-bold leading-tight text-slate-900">
            {tenant.name}
          </h1>
          {tenant.branches.length > 1 || branch.address ? (
            <p className="mt-2 text-[2.8cqw] text-slate-600">
              {[tenant.branches.length > 1 ? branch.name : null, branch.address]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
        </header>

        <div className="flex w-full flex-col items-center">
          <p className="text-[5.5cqw] font-bold text-blue-600">
            Ambil nomor antrean di sini
          </p>
          <p className="mt-1 text-[2.8cqw] text-slate-600">
            Scan dengan kamera HP. Tanpa aplikasi, tanpa daftar.
          </p>
          <div
            className="mt-[6%] w-[62%] [&_svg]:h-auto [&_svg]:w-full"
            role="img"
            aria-label={`QR code ke ${url}`}
            dangerouslySetInnerHTML={{ __html: qr }}
          />
        </div>

        <div className="w-full">
          <ol className="grid grid-cols-3 gap-[4%] text-[2.3cqw] leading-snug text-slate-700">
            {[
              "Scan QR di atas",
              "Pilih layanan, ambil nomor",
              "Tunggu dengan santai, HP berbunyi saat dipanggil",
            ].map((step, i) => (
              <li key={step} className="flex flex-col items-center gap-1">
                <span className="flex h-[2em] w-[2em] items-center justify-center rounded-full bg-blue-600 font-bold text-white">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          {hours && (
            <p className="mt-[5%] text-[2.6cqw] font-semibold text-slate-800">
              Ambil nomor pukul {hours}
            </p>
          )}
          <p className="mt-[3%] break-all text-[2.2cqw] text-slate-500">
            {queueUrl.replace(/^https?:\/\//, "")}
          </p>
        </div>
      </article>
    </div>
  );
}
