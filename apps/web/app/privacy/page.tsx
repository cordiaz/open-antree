import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

export const metadata: Metadata = {
  title: "Kebijakan Privasi · Open Antree",
  description:
    "Data apa yang dikumpulkan Open Antree, untuk apa, dan berapa lama disimpan.",
};

const UPDATED = "10 Desember 2026";

// Read per request, like DEMO_TENANT, so production.env changes need only a
// restart. Same default and floor as the API's retention setting.
function settings() {
  const days = Math.max(
    1,
    Math.floor(Number(process.env.CUSTOMER_DATA_RETENTION_DAYS ?? 1)) || 1,
  );
  return {
    retentionDays: days,
    operator: process.env.PRIVACY_OPERATOR?.trim() || null,
    contact: process.env.PRIVACY_CONTACT?.trim() || null,
  };
}

export default async function PrivacyPage() {
  await connection();
  const { retentionDays, operator, contact } = settings();
  const retention =
    retentionDays === 1 ? "1 hari" : `${retentionDays} hari`;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <article className="mx-auto max-w-2xl rounded-2xl bg-white p-6 shadow-sm sm:p-10">
        <p className="text-sm font-medium text-blue-600">OPEN ANTREE</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">
          Kebijakan Privasi
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Terakhir diperbarui {UPDATED}
        </p>

        <div className="mt-8 space-y-8 text-[15px] leading-7 text-slate-700">
          <Section title="Ringkasnya">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Untuk mengambil nomor antrean Anda tidak perlu akun. Nama dan
                nomor WhatsApp boleh dikosongkan.
              </li>
              <li>
                Nomor WhatsApp hanya dipakai untuk notifikasi antrean Anda,
                tidak untuk promosi.
              </li>
              <li>
                Nama dan nomor Anda dihapus otomatis {retention} setelah Anda
                mengambil nomor antrean.
              </li>
              <li>
                Tidak ada iklan, pelacak, atau analitik pihak ketiga. Data
                tidak dijual.
              </li>
            </ul>
          </Section>

          <Section title="Siapa yang bertanggung jawab">
            <p>
              Open Antree adalah aplikasi antrean online yang dipakai oleh
              usaha seperti salon, klinik, atau tempat sewa. Usaha tempat Anda
              mengantre menentukan layanan dan memakai data antrean untuk
              melayani Anda; dalam istilah UU No. 27 Tahun 2022 tentang
              Pelindungan Data Pribadi, usaha itu adalah pengendali data.
              {operator ? ` ${operator}` : " Penyelenggara Open Antree"}{" "}
              menjalankan aplikasi dan servernya atas nama usaha tersebut
              (prosesor data).
            </p>
          </Section>

          <Section title="Data yang dikumpulkan">
            <h3 className="font-semibold text-slate-900">
              Saat Anda mengambil nomor antrean
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                Layanan dan cabang yang Anda pilih, nomor antrean, dan
                waktu-waktunya (diambil, dipanggil, selesai).
              </li>
              <li>Nama, jika Anda mengisinya.</li>
              <li>
                Nomor WhatsApp, jika Anda mengisinya dan mencentang
                persetujuan.
              </li>
            </ul>
            <h3 className="mt-5 font-semibold text-slate-900">
              Di perangkat Anda
            </h3>
            <p className="mt-2">
              Browser Anda menyimpan kode nomor antrean Anda (local storage)
              supaya nomor itu tetap tampil saat halaman dimuat ulang. Kode itu
              tidak berisi nama atau nomor telepon. Pelanggan tidak diberi
              cookie.
            </p>
            <h3 className="mt-5 font-semibold text-slate-900">
              Akun staf usaha
            </h3>
            <p className="mt-2">
              Untuk admin dan operator: nama, email, dan password yang disimpan
              dalam bentuk hash (tidak bisa dibaca kembali), serta cookie sesi
              login.
            </p>
            <h3 className="mt-5 font-semibold text-slate-900">Log server</h3>
            <p className="mt-2">
              Server mencatat alamat IP, jenis browser, dan halaman yang dibuka
              untuk menjaga keamanan dan menangani gangguan. Log ini diganti
              otomatis dan ukurannya dibatasi.
            </p>
          </Section>

          <Section title="Untuk apa data dipakai">
            <ul className="list-disc space-y-1 pl-5">
              <li>Menjalankan antrean: memanggil nomor Anda ke loket.</li>
              <li>
                Mengirim notifikasi WhatsApp saat nomor Anda terdaftar, saat
                giliran Anda sudah dekat, dan saat nomor Anda dipanggil.
              </li>
              <li>
                Laporan untuk usaha, berupa jumlah dan lama antrean tanpa nama
                atau nomor telepon.
              </li>
            </ul>
          </Section>

          <Section title="Berapa lama disimpan">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Nama dan nomor WhatsApp dihapus otomatis {retention} setelah
                nomor antrean diambil. Setelah itu yang tersisa hanya data
                tanpa identitas untuk laporan.
              </li>
              <li>
                Server membuat cadangan database setiap hari untuk pemulihan
                bila terjadi kerusakan. Cadangan disimpan terenkripsi dan
                dihapus otomatis paling lama 30 hari kemudian.
              </li>
              <li>
                Akun staf disimpan selama usaha masih memakai Open Antree.
              </li>
            </ul>
          </Section>

          <Section title="Pihak lain yang menerima data">
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Penyedia layanan WhatsApp resmi (WhatsApp Business Platform
                milik Meta, melalui mitra resminya), hanya nomor WhatsApp Anda
                dan isi notifikasinya.
              </li>
              <li>
                Penyedia server tempat aplikasi berjalan, dan penyimpanan
                cadangan yang hanya menerima cadangan terenkripsi.
              </li>
            </ul>
            <p className="mt-3">
              Data tidak dijual atau dipakai untuk iklan. Data hanya diberikan
              kepada pihak lain bila diwajibkan oleh hukum.
            </p>
          </Section>

          <Section title="Hak Anda">
            <p>
              Anda berhak tahu data apa yang disimpan tentang Anda, meminta
              data itu diperbaiki, dan meminta data itu dihapus lebih cepat.
              Persetujuan notifikasi WhatsApp bisa Anda tarik kapan saja dengan
              meminta nomor Anda dihapus; antrean Anda tetap berjalan tanpa
              notifikasi.
            </p>
            <p className="mt-3">
              {contact ? (
                <>
                  Sampaikan permintaan kepada usaha tempat Anda mengantre, atau
                  hubungi kami di{" "}
                  {contact.includes("@") ? (
                    <a
                      href={`mailto:${contact}`}
                      className="font-medium text-blue-600 hover:underline"
                    >
                      {contact}
                    </a>
                  ) : (
                    <span className="font-medium">{contact}</span>
                  )}
                  .
                </>
              ) : (
                "Sampaikan permintaan kepada usaha tempat Anda mengantre."
              )}
            </p>
          </Section>

          <Section title="Perubahan kebijakan">
            <p>
              Bila kebijakan ini berubah, tanggal di bagian atas halaman ini
              ikut diperbarui.
            </p>
          </Section>
        </div>

        <Link
          href="/"
          className="mt-10 inline-block text-sm text-blue-600 hover:underline"
        >
          ← Beranda Open Antree
        </Link>
      </article>
    </main>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}
