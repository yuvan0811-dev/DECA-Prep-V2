import { ExamLauncherView } from '@/components/views/ExamLauncherView';

export default async function ExamPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  return <ExamLauncherView examId={decodeURIComponent(examId)} />;
}
