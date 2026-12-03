import { DecaExam, ExamQuestion } from '@/types/deca';

export function sanitizeDecaText(raw: string): string {
  if (!raw) return '';

  let text = raw
    .replace(/\u00AD/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"');

  text = text.replace(
    /(?:\s+|^)(?:Test\s*(?:Number\s*)?#?\s*\d{3,5}|\d{4}\s+HS\s+ICDC|\d{4}\s+(?:ICDC|STATE|DISTRICT|REGIONAL|SAMPLE))\s+[A-Z&/\-\s]{3,60}EXAM(?:\s*[—–\-]\s*KEY)?(?:\s+\d{1,3})?(?=\s|$)/gi,
    ' '
  );

  text = text.replace(
    /(?:\s+|^)(?:FINANCE|MARKETING|HOSPITALITY(?:\s+(?:AND|&)\s+TOURISM)?|BUSINESS\s+MANAGEMENT(?:\s+(?:AND|&)\s+ADMINISTRATION)?|ENTREPRENEURSHIP|BUSINESS\s+ADMINISTRATION\s+CORE|PERSONAL\s+FINANCIAL\s+LITERACY|PRINCIPLES\s+OF\s+[A-Z]+)\s+(?:CAREER\s+)?(?:CLUSTER\s+)?EXAM(?:\s*[—–\-]\s*KEY)?(?:\s+\d{1,3})?(?=\s|$)/gi,
    ' '
  );

  text = text.replace(
    /(?:\s+|^)(?:Test|TEST)\s+(?:Number\s+)?#?\d{3,5}(?:\s+[A-Z][A-Z\s&/\-]{2,45}EXAM(?:\s*[—–\-]\s*KEY)?)?(?:\s+\d{1,3})?(?=\s|$)/g,
    ' '
  );

  text = text.replace(
    /(?:\s+|^)Copyright\s*©[^]*?(?:MBA\s+Research[^.\n]*\.?|Columbus,\s*Ohio\.?|All\s+rights\s+reserved\.?)/gi,
    ' '
  );
  text = text.replace(/(?:\s+|^)Published\s+by\s+DECA[^.\n]*\.?/gi, ' ');
  text = text.replace(/(?:\s+|^)Page\s+\d+\s+of\s+\d+(?=\s|$)/gi, ' ');

  return text.replace(/\s+/g, ' ').trim();
}

export function sanitizeQuestion(q: ExamQuestion): { question: ExamQuestion; changed: boolean } {
  const prompt = sanitizeDecaText(q.prompt);
  const A = sanitizeDecaText(q.choices.A);
  const B = sanitizeDecaText(q.choices.B);
  const C = sanitizeDecaText(q.choices.C);
  const D = sanitizeDecaText(q.choices.D);
  const rationale = sanitizeDecaText(q.rationale);
  const sourceText = sanitizeDecaText(q.sourceText);

  const changed =
    prompt !== q.prompt ||
    A !== q.choices.A ||
    B !== q.choices.B ||
    C !== q.choices.C ||
    D !== q.choices.D ||
    rationale !== q.rationale ||
    sourceText !== q.sourceText;

  if (!changed) {
    return { question: q, changed: false };
  }

  return {
    question: {
      ...q,
      prompt,
      choices: { A, B, C, D },
      rationale,
      sourceText,
    },
    changed: true,
  };
}

export function sanitizeExamContent(exam: DecaExam): { exam: DecaExam; changed: boolean } {
  let anyChanged = false;
  const cleanedQuestions = exam.questions.map((q) => {
    const res = sanitizeQuestion(q);
    if (res.changed) anyChanged = true;
    return res.question;
  });

  if (!anyChanged) {
    return { exam, changed: false };
  }

  return {
    exam: {
      ...exam,
      questions: cleanedQuestions,
    },
    changed: true,
  };
}
