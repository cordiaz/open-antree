import Link from "next/link";
import { notFound } from "next/navigation";
import { api, orNull } from "@/lib/api";
import { requireUser, serverApi } from "@/lib/server-api";
import { LogoutButton } from "../logout-button";
import { OperatorBoard } from "./operator-board";
import { OperatorConsole } from "./operator-console";

export default async function OperatorPage({
  params,
  searchParams,
}: PageProps<"/[tenant]/operator">) {
  const { tenant: slug } = await params;
  const { counter: counterParam, branch: branchParam } = await searchParams;
  const counterId = typeof counterParam === "string" ? counterParam : null;

  const tenant = await orNull(api.tenant(slug));
  if (!tenant) {
    notFound();
  }

  const user = await requireUser(
    slug,
    `/${slug}/operator${counterId ? `?counter=${counterId}` : ""}`,
  );
  const staffApi = await serverApi();
  // An operator works at one branch only (the API enforces it too).
  const ownBranch = user.branchId
    ? (tenant.branches.find((b) => b.id === user.branchId) ?? null)
    : null;
  const otherBranchCounter =
    ownBranch !== null &&
    counterId !== null &&
    !ownBranch.counters.some((c) => c.id === counterId);
  const counter =
    counterId && !otherBranchCounter && (!user.branchId || ownBranch)
      ? await orNull(staffApi.counter(slug, counterId))
      : null;
  // Without a counter: the operator's branch, or for an admin the chosen
  // branch (default the first).
  const branch = user.branchId
    ? ownBranch
    : (tenant.branches.find((b) => b.id === branchParam) ??
      tenant.branches[0]);
  const board =
    !counter && branch ? await staffApi.board(slug, branch.id) : null;

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-sm font-semibold text-blue-600">
              OPEN ANTREE · {tenant.name}
            </p>
            <h1 className="text-xl font-bold text-slate-900">
              Operator Console
            </h1>
          </div>
          <div className="text-right">
            {counter && (
              <>
                <p className="text-sm text-slate-500">Counter</p>
                <p className="font-semibold text-slate-900">
                  {counter.counter.name}
                </p>
              </>
            )}
            <p className="text-xs text-slate-500">
              {user.name}
              {counter && (
                <>
                  {" · "}
                  <Link
                    href={`/${slug}/operator`}
                    className="text-blue-600 hover:underline"
                  >
                    Semua loket
                  </Link>
                </>
              )}
              {user.role === "admin" && (
                <>
                  {" · "}
                  <Link
                    href={`/${slug}/admin`}
                    className="text-blue-600 hover:underline"
                  >
                    Dashboard
                  </Link>
                </>
              )}
              {" · "}
              <LogoutButton slug={slug} />
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {counter ? (
          <OperatorConsole slug={slug} initialConsole={counter} />
        ) : (
          <>
            {counterId && (
              <p className="mb-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
                {otherBranchCounter
                  ? `Loket ini ada di cabang lain. Akun Anda hanya untuk ${ownBranch?.name}.`
                  : "Counter tidak ditemukan."}
              </p>
            )}
            {!user.branchId && tenant.branches.length > 1 && (
              <nav className="mb-6 flex flex-wrap gap-2">
                {tenant.branches.map((b) => (
                  <Link
                    key={b.id}
                    href={`/${slug}/operator?branch=${b.id}`}
                    className={
                      b.id === branch?.id
                        ? "rounded-full bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white"
                        : "rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    }
                  >
                    {b.name}
                  </Link>
                ))}
              </nav>
            )}
            {board ? (
              // Keyed so switching branches starts from that branch's data.
              <OperatorBoard
                key={board.branch.id}
                slug={slug}
                initialBoard={board}
              />
            ) : (
              <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
                {user.branchId
                  ? "Cabang tempat Anda bertugas sedang tidak aktif. Hubungi admin."
                  : "Belum ada cabang aktif."}
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
