import { notFound } from "next/navigation";
import { api, orNull } from "@/lib/api";
import { requireUser, serverApi } from "@/lib/server-api";
import { BranchesManager } from "./branches-manager";

export default async function BranchesPage({
  params,
}: PageProps<"/[tenant]/admin/branches">) {
  const { tenant: slug } = await params;
  const tenant = await orNull(api.tenant(slug));
  if (!tenant) {
    notFound();
  }
  await requireUser(slug, `/${slug}/admin/branches`, ["admin"]);
  const branches = await (await serverApi()).admin.branches(slug);

  return (
    <BranchesManager
      slug={slug}
      tenantName={tenant.name}
      initialBranches={branches}
    />
  );
}
