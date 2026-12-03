import { QuestionBankView } from '@/components/views/QuestionBankView';

export default async function ExamQuestionsPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  return <QuestionBankView examId={decodeURIComponent(examId)} />;
}
