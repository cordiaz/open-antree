"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Ticket } from "@/lib/api";
import { FINISHED, readStoredTicketId } from "./queue-client";

type Branch = { id: string; name: string; serviceIds: string[] };

// On the branch picker: a customer coming back with a ticket from today is
// pointed to the branch it belongs to.
export function ResumeTicket({
  slug,
  branches,
}: {
  slug: string;
  branches: Branch[];
}) {
  const [found, setFound] = useState<{ ticket: Ticket; branch: Branch }>();

  useEffect(() => {
    const ticketId = readStoredTicketId(slug);
    if (!ticketId) return;
    api
      .ticket(slug, ticketId)
      .then((ticket) => {
        const branch = branches.find((b) =>
          b.serviceIds.includes(ticket.service.id),
        );
        if (branch && !FINISHED.includes(ticket.status)) {
          setFound({ ticket, branch });
        }
      })
      .catch(() => {});
  }, [slug, branches]);

  if (!found) return null;
  return (
    <Link
      href={`/${slug}/queue?branch=${found.branch.id}`}
      className="mb-6 block rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800 hover:bg-blue-100"
    >
      Anda punya nomor antrean <strong>{found.ticket.code}</strong> di{" "}
      {found.branch.name}. Lihat nomor Anda →
    </Link>
  );
}
