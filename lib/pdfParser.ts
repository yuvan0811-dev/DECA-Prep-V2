'use client';

import {
  ChoiceLetter,
  DecaExam,
  ExamQuestion,
  ParseReport,
  getInstructionalAreaName,
} from '@/types/deca';
import { computeQuestionFlags, doesExamNeedReview } from '@/lib/analytics';
import { sanitizeDecaText } from '@/lib/textSanitizer';

interface PositionedSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const MAX_PDF_BYTES = 4 * 1024 * 1024;

const CLUSTER_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Marketing Cluster', regex: /\bMARKETING\s+CLUSTER\b/i },
  { label: 'Finance Cluster', regex: /\bFINANCE\s+CLUSTER\b/i },
  { label: 'Hospitality & Tourism Cluster', regex: /\bHOSPITALITY\s+(?:AND|&)\s+TOURISM\b/i },
  {
    label: 'Business Management & Administration',
    regex: /\bBUSINESS\s+MANAGEMENT\s+(?:AND|&)\s+ADMINISTRATION\b/i,
  },
  { label: 'Entrepreneurship Cluster', regex: /\bENTREPRENEURSHIP\b/i },
  { label: 'Business Administration Core', regex: /\bBUSINESS\s+ADMINISTRATION\s+CORE\b/i },
  { label: 'Personal Financial Literacy', regex: /\bPERSONAL\s+FINANCIAL\s+LITERACY\b/i },
  { label: 'Principles of Marketing', regex: /\bPRINCIPLES\s+OF\s+MARKETING\b/i },
  { label: 'Principles of Finance', regex: /\bPRINCIPLES\s+OF\s+FINANCE\b/i },
  { label: 'Principles of Business', regex: /\bPRINCIPLES\s+OF\s+BUSINESS\b/i },
  { label: 'Principles of Hospitality', regex: /\bPRINCIPLES\s+OF\s+HOSPITALITY\b/i },
];

export async function computeSha256(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isBoilerplateLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^copyright\s*©/i.test(trimmed)) return true;
  if (/mba\s+research\s+and\s+curriculum\s+center/i.test(trimmed)) return true;
  if (/^all\s+rights\s+reserved\.?$/i.test(trimmed)) return true;
  if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(trimmed)) return true;
  if (/^\d{1,3}$/.test(trimmed)) return true;
  if (/^published\s+by\s+deca/i.test(trimmed)) return true;
  if (
    /^(?:Test\s*(?:Number\s*)?#?\s*\d{3,5}|\d{4}\s+HS\s+ICDC|\d{4})\s+[A-Z\s&/\-]+EXAM(?:\s*[—–\-]\s*KEY)?\s*\d*$/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (/^Test\s+(?:Number\s+)?#?\d{3,5}$/i.test(trimmed)) return true;
  if (/^[A-Z\s&/\-]{3,50}(?:CLUSTER\s+)?EXAM(?:\s*[—–\-]\s*KEY)?\s*\d*$/i.test(trimmed)) return true;
  if (/^KEY$/i.test(trimmed)) return true;
  return false;
}

function groupSpansIntoLines(spans: PositionedSpan[]): string[] {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > 3.5) return dy;
    return a.x - b.x;
  });

  const rows: PositionedSpan[][] = [];
  for (const span of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - span.y) <= 3.5) {
      lastRow.push(span);
    } else {
      rows.push([span]);
    }
  }

  return rows
    .map((row) => {
      row.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = -1;
      for (const item of row) {
        if (
          prevEnd >= 0 &&
          item.x - prevEnd > 2.2 &&
          !line.endsWith(' ') &&
          !item.str.startsWith(' ')
        ) {
          line += ' ';
        }
        line += item.str;
        prevEnd = item.x + item.width;
      }
      return line.replace(/\s+/g, ' ').trim();
    })
    .filter((l) => l.length > 0);
}

function extractOrderedPageLines(spans: PositionedSpan[], pageWidth: number): string[] {
  if (spans.length === 0) return [];

  const midX = pageWidth * 0.48;
  const gutterMin = pageWidth * 0.44;
  const gutterMax = pageWidth * 0.54;

  const spanningMid = spans.filter((s) => s.x < gutterMin && s.x + s.width > gutterMax);
  const leftSpans = spans.filter((s) => s.x + s.width <= gutterMax);
  const rightSpans = spans.filter((s) => s.x >= gutterMin);

  const isTwoColumn =
    leftSpans.length >= 12 &&
    rightSpans.length >= 12 &&
    spanningMid.length <= Math.max(4, spans.length * 0.06);

  if (!isTwoColumn) {
    return groupSpansIntoLines(spans);
  }

  const headerSpans: PositionedSpan[] = [];
  const leftCol: PositionedSpan[] = [];
  const rightCol: PositionedSpan[] = [];

  for (const s of spans) {
    if (s.x < gutterMin && s.x + s.width > gutterMax) {
      headerSpans.push(s);
    } else if (s.x < midX) {
      leftCol.push(s);
    } else {
      rightCol.push(s);
    }
  }

  return [
    ...groupSpansIntoLines(headerSpans),
    ...groupSpansIntoLines(leftCol),
    ...groupSpansIntoLines(rightCol),
  ];
}

function extractInlineChoices(
  text: string
): { stem: string; choices: Partial<Record<ChoiceLetter, string>> } | null {
  const markerRegex = /(?:^|\s)([A-D])[.)]\s+/g;
  const matches: Array<{ letter: ChoiceLetter; start: number; contentStart: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = markerRegex.exec(text)) !== null) {
    const letter = m[1] as ChoiceLetter;
    matches.push({
      letter,
      start: m.index,
      contentStart: m.index + m[0].length,
    });
  }

  const order: ChoiceLetter[] = ['A', 'B', 'C', 'D'];
  const picked: typeof matches = [];
  let nextIdx = 0;
  for (const item of matches) {
    if (item.letter === order[nextIdx]) {
      picked.push(item);
      nextIdx += 1;
      if (nextIdx >= order.length) break;
    }
  }

  if (picked.length < 2) return null;

  const stem = text.slice(0, picked[0].start).trim();
  const choices: Partial<Record<ChoiceLetter, string>> = {};
  for (let i = 0; i < picked.length; i += 1) {
    const end = i + 1 < picked.length ? picked[i + 1].start : text.length;
    choices[picked[i].letter] = text.slice(picked[i].contentStart, end).trim();
  }
  return { stem, choices };
}

interface ParsedKeyEntry {
  number: number;
  answer: ChoiceLetter | null;
  rationale: string;
  performanceIndicator: string;
  sourceText: string;
}

function findKeySplitIndex(lines: string[]): { splitIndex: number; explicitHeader: boolean } {
  let seenQuestion = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!seenQuestion && /^1[.)]\s+/.test(line)) {
      seenQuestion = true;
      continue;
    }
    if (
      (seenQuestion || i >= 12) &&
      /^(?:.*(?:EXAM|TEST)\s*[—–\-:]\s*KEY|ANSWER\s+KEY|DESCRIPTIVE\s+KEY|KEY\s*)$/i.test(line)
    ) {
      return { splitIndex: i + 1, explicitHeader: true };
    }
  }

  let highestSeen = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    const qMatch = line.match(/^(\d{1,3})[.)]\s+(.+)$/);
    if (qMatch) {
      const num = parseInt(qMatch[1], 10);
      const rest = qMatch[2].trim();
      if (num > highestSeen && num <= 200) {
        highestSeen = num;
      }
      if (highestSeen >= 3 && num === 1 && /^[A-D](?:\b|[.)])/.test(rest)) {
        return { splitIndex: i, explicitHeader: false };
      }
    }
  }

  return { splitIndex: -1, explicitHeader: false };
}

function parseQuestionsSection(lines: string[]): Map<
  number,
  { prompt: string; choices: Record<ChoiceLetter, string> }
> {
  const result = new Map<number, { prompt: string; choices: Record<ChoiceLetter, string> }>();

  let currentNum: number | null = null;
  let currentPromptParts: string[] = [];
  let currentChoices: Record<ChoiceLetter, string> = { A: '', B: '', C: '', D: '' };
  let activeChoice: ChoiceLetter | null = null;

  const flush = () => {
    if (currentNum === null) return;
    let prompt = sanitizeDecaText(currentPromptParts.join(' '));
    const choices: Record<ChoiceLetter, string> = {
      A: sanitizeDecaText(currentChoices.A),
      B: sanitizeDecaText(currentChoices.B),
      C: sanitizeDecaText(currentChoices.C),
      D: sanitizeDecaText(currentChoices.D),
    };

    if (!choices.A && !choices.B) {
      const inline = extractInlineChoices(prompt);
      if (inline) {
        prompt = sanitizeDecaText(inline.stem);
        if (inline.choices.A) choices.A = sanitizeDecaText(inline.choices.A);
        if (inline.choices.B) choices.B = sanitizeDecaText(inline.choices.B);
        if (inline.choices.C) choices.C = sanitizeDecaText(inline.choices.C);
        if (inline.choices.D) choices.D = sanitizeDecaText(inline.choices.D);
      }
    }

    if (!result.has(currentNum)) {
      result.set(currentNum, { prompt, choices });
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || isBoilerplateLine(line)) continue;

    const qStart = line.match(/^(\d{1,3})[.)]\s+(.+)$/);
    if (qStart) {
      const num = parseInt(qStart[1], 10);
      const isPlausibleNext =
        num >= 1 &&
        num <= 200 &&
        (currentNum === null ? num <= 5 : num > currentNum && num <= currentNum + 8);

      if (isPlausibleNext) {
        flush();
        currentNum = num;
        currentPromptParts = [qStart[2].trim()];
        currentChoices = { A: '', B: '', C: '', D: '' };
        activeChoice = null;
        continue;
      }
    }

    if (currentNum === null) continue;

    const multiChoice = line.match(/^([A-D])[.)]\s+(.+?)\s+([B-D])[.)]\s+(.+)$/);
    if (multiChoice) {
      const c1 = multiChoice[1] as ChoiceLetter;
      const c2 = multiChoice[3] as ChoiceLetter;
      if (c2 > c1) {
        currentChoices[c1] =
          (currentChoices[c1] ? `${currentChoices[c1]} ` : '') + multiChoice[2].trim();
        currentChoices[c2] =
          (currentChoices[c2] ? `${currentChoices[c2]} ` : '') + multiChoice[4].trim();
        activeChoice = c2;
        continue;
      }
    }

    const choiceMatch = line.match(/^([A-D])[.)]\s*(.*)$/);
    if (choiceMatch) {
      const letter = choiceMatch[1] as ChoiceLetter;
      activeChoice = letter;
      if (choiceMatch[2]) {
        currentChoices[letter] =
          (currentChoices[letter] ? `${currentChoices[letter]} ` : '') + choiceMatch[2].trim();
      }
      continue;
    }

    if (activeChoice) {
      currentChoices[activeChoice] = `${currentChoices[activeChoice]} ${line}`.trim();
    } else {
      currentPromptParts.push(line);
    }
  }

  flush();
  return result;
}

function parseKeySection(lines: string[]): Map<number, ParsedKeyEntry> {
  const entries = new Map<number, ParsedKeyEntry>();

  const compactRegex = /\b(\d{1,3})\.\s*([A-D])(?=\s+\d{1,3}\.|\s*$)/g;
  let compactHits = 0;
  for (const line of lines) {
    const matches = [...line.matchAll(compactRegex)];
    if (matches.length >= 2) {
      compactHits += matches.length;
      for (const m of matches) {
        const num = parseInt(m[1], 10);
        const answer = m[2] as ChoiceLetter;
        if (num >= 1 && num <= 200 && !entries.has(num)) {
          entries.set(num, {
            number: num,
            answer,
            rationale: '',
            performanceIndicator: '',
            sourceText: '',
          });
        }
      }
    }
  }
  if (compactHits >= 10) {
    return entries;
  }
  entries.clear();

  let currentNum: number | null = null;
  let currentAnswer: ChoiceLetter | null = null;
  let bodyLines: string[] = [];
  let sourceLines: string[] = [];

  const flush = () => {
    if (currentNum === null) return;
    const fullText = [...bodyLines, ...sourceLines].join(' ');
    const piMatch = fullText.match(/\b([A-Z]{2,3}:\d{3})\b/);
    const performanceIndicator = piMatch ? piMatch[1].toUpperCase() : '';
    const rationale = sanitizeDecaText(bodyLines.join(' '));
    const sourceText = sanitizeDecaText(sourceLines.join(' · '));

    if (!entries.has(currentNum)) {
      entries.set(currentNum, {
        number: currentNum,
        answer: currentAnswer,
        rationale,
        performanceIndicator,
        sourceText,
      });
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || isBoilerplateLine(line)) continue;

    const itemMatch = line.match(/^(\d{1,3})[.)]\s*([A-D])(?:\s*[.)—–\-:]?\s*(.*))?$/);
    if (itemMatch) {
      const num = parseInt(itemMatch[1], 10);
      const isPlausible =
        num >= 1 &&
        num <= 200 &&
        (currentNum === null ? num <= 5 : num > currentNum && num <= currentNum + 10);

      if (isPlausible) {
        flush();
        currentNum = num;
        currentAnswer = itemMatch[2] as ChoiceLetter;
        bodyLines = itemMatch[3] ? [itemMatch[3].trim()] : [];
        sourceLines = [];
        continue;
      }
    }

    if (currentNum === null) continue;

    if (/^SOURCE\s*:/i.test(line)) {
      sourceLines.push(line);
    } else {
      bodyLines.push(line);
    }
  }

  flush();
  return entries;
}

function detectMetadata(
  firstPageText: string,
  allTextSample: string,
  filename: string
): { title: string; cluster: string; testCode: string; signals: string[] } {
  const signals: string[] = [];

  let cluster = 'DECA Cluster Exam';
  for (const item of CLUSTER_PATTERNS) {
    if (item.regex.test(firstPageText) || item.regex.test(allTextSample)) {
      cluster = item.label;
      signals.push(`Cluster detected: ${item.label}`);
      break;
    }
  }

  const testCodeMatch =
    firstPageText.match(/\bTEST\s*(?:CODE\s*)?#?\s*([A-Z0-9-]{3,12})\b/i) ||
    allTextSample.match(/\bTEST\s+(\d{3,5})\b/i);
  const testCode = testCodeMatch ? `TEST ${testCodeMatch[1].toUpperCase()}` : '';
  if (testCode) {
    signals.push(`Exam code: ${testCode}`);
  }

  if (/mba\s+research/i.test(allTextSample)) {
    signals.push('MBA Research formatting markers found');
  }
  if (/SOURCE\s*:\s*[A-Z]{2,3}:\d{3}/i.test(allTextSample)) {
    signals.push('Official Performance Indicator SOURCE tags detected');
  }

  const cleanBase = filename
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const title =
    cluster !== 'DECA Cluster Exam' && testCode
      ? `${cluster} (${testCode})`
      : cleanBase || (testCode ? `${cluster} ${testCode}` : cluster);

  return { title, cluster, testCode, signals };
}

export async function parseDecaPdfFile(
  file: File,
  onProgress?: (stage: string, pct: number) => void
): Promise<DecaExam> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('Only PDF files are supported.');
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('PDF exceeds the 4 MB limit. Please choose a smaller file.');
  }
  if (file.size === 0) {
    throw new Error('The selected PDF file is empty.');
  }

  onProgress?.('Fingerprinting file…', 10);
  const buffer = await file.arrayBuffer();
  const sha256 = await computeSha256(buffer);

  onProgress?.('Loading PDF engine…', 20);
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  onProgress?.('Reading PDF pages…', 25);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  const allLines: string[] = [];
  let firstPageText = '';

  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    const pct = 25 + Math.round((pageNum / pageCount) * 50);
    onProgress?.(`Extracting page ${pageNum} of ${pageCount}…`, pct);

    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const spans: PositionedSpan[] = [];
    for (const item of textContent.items) {
      if ('str' in item && item.str.trim().length > 0) {
        const tx = item.transform;
        spans.push({
          str: item.str,
          x: tx[4],
          y: tx[5],
          width: item.width,
          height: item.height || Math.abs(tx[3]) || 10,
        });
      }
    }

    const pageLines = extractOrderedPageLines(spans, viewport.width);
    if (pageNum === 1) {
      firstPageText = pageLines.join('\n');
    }
    allLines.push(...pageLines);
  }

  if (allLines.length === 0) {
    throw new Error(
      'No selectable text was found in this PDF. Scanned image-only PDFs cannot be deterministically parsed without OCR.'
    );
  }

  onProgress?.('Separating questions and descriptive key…', 82);
  const sampleText = allLines.slice(0, 250).join('\n') + '\n' + allLines.slice(-250).join('\n');
  const meta = detectMetadata(firstPageText, sampleText, file.name);

  const { splitIndex, explicitHeader } = findKeySplitIndex(allLines);
  const questionLines = splitIndex > 0 ? allLines.slice(0, splitIndex) : allLines;
  const keyLines = splitIndex > 0 ? allLines.slice(splitIndex) : [];

  const parsedQuestions = parseQuestionsSection(questionLines);
  const parsedKeys =
    keyLines.length > 0 ? parseKeySection(keyLines) : new Map<number, ParsedKeyEntry>();

  if (splitIndex > 0) {
    meta.signals.push(
      explicitHeader
        ? 'Descriptive answer key section isolated by header'
        : 'Answer key section detected by question numbering reset'
    );
  }

  onProgress?.('Verifying answers and performance indicators…', 94);

  const allNumbers = Array.from(
    new Set<number>([...parsedQuestions.keys(), ...parsedKeys.keys()])
  ).sort((a, b) => a - b);

  if (allNumbers.length === 0) {
    throw new Error(
      'Could not locate numbered multiple-choice questions (1. … A. B. C. D.) in this PDF.'
    );
  }

  const questions: ExamQuestion[] = allNumbers.map((num) => {
    const q = parsedQuestions.get(num);
    const k = parsedKeys.get(num);

    const piCode = k?.performanceIndicator || '';
    const item: ExamQuestion = {
      number: num,
      prompt: q?.prompt || '',
      choices: q?.choices || { A: '', B: '', C: '', D: '' },
      correctAnswer: k?.answer ?? null,
      rationale: k?.rationale || '',
      performanceIndicator: piCode,
      instructionalArea: piCode ? getInstructionalAreaName(piCode) : '',
      sourceText: k?.sourceText || '',
      flags: [],
    };
    item.flags = computeQuestionFlags(item);
    return item;
  });

  const matchedKeyCount = questions.filter((q) => q.correctAnswer !== null).length;
  const piDetectedCount = questions.filter((q) => q.performanceIndicator.length > 0).length;
  const flaggedCount = questions.filter(
    (q) =>
      q.flags.includes('missing_key') ||
      q.flags.includes('incomplete_choices') ||
      q.flags.includes('uncertain_text')
  ).length;

  const warnings: string[] = [];
  if (splitIndex < 0) {
    warnings.push(
      'No separate answer key section was found. You can add answer keys manually in Review Extraction.'
    );
  }
  if (matchedKeyCount < questions.length) {
    warnings.push(
      `${questions.length - matchedKeyCount} question${
        questions.length - matchedKeyCount === 1 ? '' : 's'
      } have no matched answer key and will not be guessed.`
    );
  }
  const incompleteChoiceCount = questions.filter((q) =>
    q.flags.includes('incomplete_choices')
  ).length;
  if (incompleteChoiceCount > 0) {
    warnings.push(
      `${incompleteChoiceCount} question${
        incompleteChoiceCount === 1 ? '' : 's'
      } appear to have missing answer options (A–D).`
    );
  }

  const parseReport: ParseReport = {
    pageCount,
    detectedSignals: meta.signals,
    questionCount: questions.length,
    matchedKeyCount,
    piDetectedCount,
    flaggedCount,
    keySectionDetected: splitIndex > 0,
    warnings,
  };

  const now = Date.now();
  const id = `exam_${now.toString(36)}_${sha256.slice(0, 8)}`;

  onProgress?.('Extraction complete', 100);

  return {
    id,
    title: meta.title.slice(0, 200),
    filename: file.name.slice(0, 255),
    sha256,
    cluster: meta.cluster.slice(0, 120),
    testCode: meta.testCode.slice(0, 64),
    needsReview: doesExamNeedReview(questions),
    parseReport,
    questions,
    createdAtMs: now,
    updatedAtMs: now,
  };
}
