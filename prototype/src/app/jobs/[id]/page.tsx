import { JobDetailScreen } from "@/features/report/JobDetailScreen";

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <JobDetailScreen jobId={id} />;
}
