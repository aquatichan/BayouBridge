import { sampleFollowUps, samplePapers } from "@/lib/cases";
import { deleteCase, getCase } from "@/lib/store";

// GET /api/cases/:id     the case's profile and documents (for picking up after a page reload)
// DELETE /api/cases/:id  forget the case and every file uploaded to it, right away
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const rec = await getCase((await params).id);
  if (!rec?.profile) return Response.json({ error: "This case has expired or was deleted." }, { status: 404 });
  const { name, address, language, sample, demo } = rec.profile;
  return Response.json({ profile: { name, address, language, sample, demo }, documents: rec.documents, state: rec.state ? {...rec.state,events:[...rec.state.events,...rec.extraEvents]} : null, followUps: sampleFollowUps(demo), papers: samplePapers(demo) });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!(await getCase(id))?.profile) return Response.json({ error: "Case not found." }, { status: 404 });
  await deleteCase(id);
  return Response.json({ deleted: true });
}
