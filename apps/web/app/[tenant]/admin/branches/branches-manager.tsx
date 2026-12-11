"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, type ManagedBranch } from "@/lib/api";
import { redirectToLoginIfUnauthorized } from "@/lib/session-client";
import { ActiveBadge, Button, Card, errorMessage, inputClass } from "../ui";

// Time inputs sized to their content rather than the full row.
const timeClass = `${inputClass.replace("w-full ", "")} w-32`;

export function BranchesManager({
  slug,
  tenantName,
  initialBranches,
}: {
  slug: string;
  tenantName: string;
  initialBranches: ManagedBranch[];
}) {
  const [branches, setBranches] = useState(initialBranches);
  // The header shows the business name; other pages list active branches.
  const router = useRouter();

  return (
    <div className="space-y-6">
      <BusinessNameForm
        slug={slug}
        initialName={tenantName}
        onSaved={() => router.refresh()}
      />

      <Card
        title="Tambah cabang"
        description="Setelah cabang dibuat, tambahkan layanan dan loketnya di menu Layanan dan Loket, lalu operatornya di Akun Staf."
      >
        <CreateBranchForm
          slug={slug}
          onCreated={(branch) => {
            setBranches((list) => [...list, branch]);
            router.refresh();
          }}
        />
      </Card>

      <Card
        title={`Cabang (${branches.length})`}
        description="Di luar jam ambil nomor, pelanggan tidak bisa mengambil nomor; operator tetap bisa melayani antrean yang tersisa. Cabang nonaktif hilang dari halaman pelanggan dan operator. Cabang yang masih punya antrean hari ini, atau cabang aktif terakhir, tidak bisa dinonaktifkan."
      >
        <div className="divide-y divide-slate-100">
          {branches.map((branch) => (
            <BranchRow
              key={branch.id}
              slug={slug}
              branch={branch}
              onSaved={(updated) => {
                setBranches((list) =>
                  list.map((b) => (b.id === updated.id ? updated : b)),
                );
                router.refresh();
              }}
            />
          ))}
        </div>
      </Card>
    </div>
  );
}

function BusinessNameForm({
  slug,
  initialName,
  onSaved,
}: {
  slug: string;
  initialName: string;
  onSaved: () => void;
}) {
  const [saved, setSaved] = useState(initialName);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const tenant = await api.admin.updateTenant(slug, { name });
      setSaved(tenant.name);
      setName(tenant.name);
      onSaved();
    } catch (e) {
      if (!redirectToLoginIfUnauthorized(e)) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Nama usaha"
      description="Tampil di halaman pelanggan dan pesan WhatsApp. Alamat halaman tetap sama."
    >
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
        <input
          aria-label="Nama usaha"
          required
          maxLength={100}
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          type="submit"
          variant="primary"
          disabled={busy || name.trim() === saved}
        >
          Simpan
        </Button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </Card>
  );
}

function CreateBranchForm({
  slug,
  onCreated,
}: {
  slug: string;
  onCreated: (branch: ManagedBranch) => void;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await api.admin.createBranch(slug, {
          name,
          address: address.trim() || undefined,
        }),
      );
      setName("");
      setAddress("");
    } catch (e) {
      if (!redirectToLoginIfUnauthorized(e)) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
      <input
        aria-label="Nama cabang"
        placeholder="Nama cabang, misalnya Bandung"
        required
        maxLength={100}
        className={inputClass}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        aria-label="Alamat cabang"
        placeholder="Alamat (opsional)"
        maxLength={300}
        className={inputClass}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
      />
      <Button type="submit" variant="primary" disabled={busy}>
        Tambah
      </Button>
      {error && <p className="text-sm text-red-600 sm:col-span-3">{error}</p>}
    </form>
  );
}

function BranchRow({
  slug,
  branch,
  onSaved,
}: {
  slug: string;
  branch: ManagedBranch;
  onSaved: (branch: ManagedBranch) => void;
}) {
  const [name, setName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address ?? "");
  const [opensAt, setOpensAt] = useState(branch.opensAt ?? "");
  const [closesAt, setClosesAt] = useState(branch.closesAt ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed =
    name.trim() !== branch.name ||
    address.trim() !== (branch.address ?? "") ||
    opensAt !== (branch.opensAt ?? "") ||
    closesAt !== (branch.closesAt ?? "");

  async function save(body: Parameters<typeof api.admin.updateBranch>[2]) {
    setBusy(true);
    setError(null);
    try {
      const updated = await api.admin.updateBranch(slug, branch.id, body);
      onSaved(updated);
      setName(updated.name);
      setAddress(updated.address ?? "");
      setOpensAt(updated.opensAt ?? "");
      setClosesAt(updated.closesAt ?? "");
    } catch (e) {
      if (!redirectToLoginIfUnauthorized(e)) setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="py-4">
      <div className="grid items-center gap-3 lg:grid-cols-[1fr_2fr_auto_auto_auto]">
        <input
          aria-label={`Nama cabang ${branch.name}`}
          maxLength={100}
          className={inputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label={`Alamat cabang ${branch.name}`}
          placeholder="Alamat (opsional)"
          maxLength={300}
          className={inputClass}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <ActiveBadge active={branch.isActive} />
        <Button
          variant="primary"
          disabled={!changed || !name.trim() || busy}
          onClick={() =>
            save({
              name: name.trim(),
              address: address.trim(),
              opensAt: opensAt || null,
              closesAt: closesAt || null,
            })
          }
        >
          Simpan
        </Button>
        <Button
          disabled={busy}
          onClick={() => save({ isActive: !branch.isActive })}
        >
          {branch.isActive ? "Nonaktifkan" : "Aktifkan"}
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span>Ambil nomor dari</span>
        <input
          type="time"
          aria-label={`Jam buka ${branch.name}`}
          className={timeClass}
          value={opensAt}
          onChange={(e) => setOpensAt(e.target.value)}
        />
        <span>sampai last order</span>
        <input
          type="time"
          aria-label={`Last order ${branch.name}`}
          className={timeClass}
          value={closesAt}
          onChange={(e) => setClosesAt(e.target.value)}
        />
        {opensAt || closesAt ? (
          <button
            type="button"
            className="text-blue-600 hover:underline"
            onClick={() => {
              setOpensAt("");
              setClosesAt("");
            }}
          >
            Buka 24 jam
          </button>
        ) : (
          <span className="text-slate-400">(kosong: buka 24 jam)</span>
        )}
        <Link
          href={`/${slug}/admin/branches/${branch.id}/poster`}
          className="ml-auto font-medium text-blue-600 hover:underline"
        >
          Poster QR
        </Link>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
