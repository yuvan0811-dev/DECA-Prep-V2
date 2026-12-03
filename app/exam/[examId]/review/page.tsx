import { ExtractionReviewView } from '@/components/views/ExtractionReviewView';

export default async function ExamReviewPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  return <ExtractionReviewView examId={decodeURIComponent(examId)} />;
}
