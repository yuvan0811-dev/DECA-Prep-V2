import { ExamRunnerView } from '@/components/views/ExamRunnerView';

export default async function AttemptPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  return <ExamRunnerView attemptId={decodeURIComponent(attemptId)} />;
}
