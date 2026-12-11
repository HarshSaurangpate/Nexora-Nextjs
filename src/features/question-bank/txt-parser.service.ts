import crypto from 'node:crypto';
import { AppError } from '@/lib/api/error-handler';
import { ValidationErrorDetail } from '@/lib/api/response';
import { ParsedQuestionDraft, QuestionOption } from '@/types';

function makeErrorDetail(field: string, message: string): ValidationErrorDetail {
  return { field, msg: message, message };
}

export const MAX_TXT_FILE_BYTES = 256 * 1024; // 256 KB
const REQUIRED_QUESTION_COUNT = 4;
const MAX_QUESTION_LEN = 2000;
const MAX_OPTION_LEN = 500;
const MAX_EXPLANATION_LEN = 2000;
const MAX_TOPIC_LEN = 100;

export function normalizeQuestionForHash(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function computeQuestionHash(questionText: string): string {
  return crypto
    .createHash('sha256')
    .update(normalizeQuestionForHash(questionText))
    .digest('hex');
}

export async function validateAndReadTxtFile(file: File): Promise<{
  text: string;
  fileName: string;
}> {
  if (!file || typeof file.arrayBuffer !== 'function' || file.size === 0) {
    throw new AppError('Please select a non-empty .txt file.', 400);
  }

  const fileName = (file.name || '').trim() || 'questions.txt';
  if (!fileName.toLowerCase().endsWith('.txt')) {
    throw new AppError('Only .txt files are allowed.', 400);
  }

  if (
    file.type &&
    file.type !== 'text/plain' &&
    file.type !== 'application/octet-stream'
  ) {
    throw new AppError(
      `Invalid file MIME type "${file.type}". Only plain text (.txt) files are accepted.`,
      400
    );
  }

  if (file.size > MAX_TXT_FILE_BYTES) {
    throw new AppError(
      `File size exceeds the ${Math.round(MAX_TXT_FILE_BYTES / 1024)} KB limit.`,
      400
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.includes(0)) {
    throw new AppError(
      'Binary content detected. Please upload a valid UTF-8 plain text (.txt) file.',
      400
    );
  }

  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  if (!text.trim()) {
    throw new AppError('The uploaded .txt file is empty.', 400);
  }

  return { text, fileName };
}

interface RawBlock {
  declaredNumber: number;
  bodyLines: string[];
}

function splitIntoQuestionBlocks(rawText: string): RawBlock[] {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const blocks: RawBlock[] = [];
  let current: RawBlock | null = null;

  const headerRegex = /^\s*QUESTION\s+(\d+)\s*:\s*(.*)$/i;
  const dividerRegex = /^\s*-{3,}\s*$/;

  for (const rawLine of lines) {
    if (dividerRegex.test(rawLine)) {
      continue;
    }

    const match = rawLine.match(headerRegex);
    if (match) {
      if (current) blocks.push(current);
      current = {
        declaredNumber: parseInt(match[1], 10),
        bodyLines: match[2].trim() ? [match[2].trim()] : [],
      };
      continue;
    }

    if (current) {
      current.bodyLines.push(rawLine);
    }
  }

  if (current) blocks.push(current);
  return blocks;
}

type ParseSection = 'question' | 'option' | 'correct' | 'reason' | 'topic';

/**
 * Parses and strictly validates a standardized 4-question MCQ .txt document.
 * Throws AppError(400, ..., details) if any structural or content rule fails.
 */
export function parseAndValidateQuestionTxt(
  rawText: string,
  defaultTopic?: string | null
): ParsedQuestionDraft[] {
  const errors: ValidationErrorDetail[] = [];
  const blocks = splitIntoQuestionBlocks(rawText);

  if (blocks.length === 0) {
    throw new AppError(
      'No "QUESTION 1:" .. "QUESTION 4:" headers found. Please follow the standardized TXT format.',
      400,
      [
        makeErrorDetail(
          'file',
          'File must contain QUESTION 1:, QUESTION 2:, QUESTION 3:, and QUESTION 4: sections.'
        ),
      ]
    );
  }

  if (blocks.length !== REQUIRED_QUESTION_COUNT) {
    errors.push(
      makeErrorDetail(
        'question_count',
        `Exactly ${REQUIRED_QUESTION_COUNT} questions are required, but found ${blocks.length}.`
      )
    );
  }

  const parsedQuestions: ParsedQuestionDraft[] = [];
  const seenHashes = new Map<string, number>();

  const optionLineRegex = /^\s*([A-D])\s*[.)]\s*(.*)$/;
  const correctRegex = /^\s*CORRECT\s+ANSWER\s*:\s*(.*)$/i;
  const reasonRegex = /^\s*(?:REASON|EXPLANATION)\s*:\s*(.*)$/i;
  const topicRegex = /^\s*(?:TOPIC|SUBJECT)\s*:\s*(.*)$/i;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    const qLabel = `Question ${i + 1}`;
    const qField = `question_${i + 1}`;

    if (block.declaredNumber !== i + 1) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: Expected header "QUESTION ${i + 1}:" but found "QUESTION ${block.declaredNumber}:".`
        )
      );
    }

    const questionLines: string[] = [];
    const options: Partial<Record<QuestionOption, string>> = {};
    const duplicateOptions = new Set<string>();
    const reasonLines: string[] = [];
    let correctRaw = '';
    let correctLineCount = 0;
    let topicLine = defaultTopic?.trim() || '';

    let activeSection: ParseSection = 'question';
    let activeOption: QuestionOption | null = null;

    for (const rawLine of block.bodyLines) {
      const trimmed = rawLine.trim();

      const topicMatch = rawLine.match(topicRegex);
      if (topicMatch) {
        topicLine = topicMatch[1].trim();
        activeSection = 'topic';
        continue;
      }

      const correctMatch = rawLine.match(correctRegex);
      if (correctMatch) {
        correctLineCount += 1;
        correctRaw = correctMatch[1].trim();
        activeSection = 'correct';
        activeOption = null;
        continue;
      }

      const reasonMatch = rawLine.match(reasonRegex);
      if (reasonMatch) {
        if (reasonMatch[1].trim()) {
          reasonLines.push(reasonMatch[1].trim());
        }
        activeSection = 'reason';
        activeOption = null;
        continue;
      }

      const optMatch = rawLine.match(optionLineRegex);
      if (optMatch && (activeSection === 'question' || activeSection === 'option')) {
        const key = optMatch[1].toUpperCase() as QuestionOption;
        if (options[key] !== undefined) {
          duplicateOptions.add(key);
        }
        options[key] = optMatch[2].trim();
        activeSection = 'option';
        activeOption = key;
        continue;
      }

      if (!trimmed) continue;

      if (activeSection === 'question') {
        questionLines.push(trimmed);
      } else if (activeSection === 'option' && activeOption) {
        options[activeOption] = `${options[activeOption] || ''} ${trimmed}`.trim();
      } else if (activeSection === 'reason') {
        reasonLines.push(trimmed);
      } else if (activeSection === 'correct' && !correctRaw) {
        correctRaw = trimmed;
      }
    }

    const questionText = questionLines.join(' ').trim();
    const explanation = reasonLines.join(' ').trim();

    if (!questionText) {
      errors.push(
        makeErrorDetail(qField, `${qLabel}: Question text cannot be empty.`)
      );
    } else if (questionText.length > MAX_QUESTION_LEN) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: Question text exceeds ${MAX_QUESTION_LEN} characters.`
        )
      );
    }

    for (const dupOpt of duplicateOptions) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: Option ${dupOpt} appears multiple times.`
        )
      );
    }

    const requiredOpts: QuestionOption[] = ['A', 'B', 'C', 'D'];
    for (const optKey of requiredOpts) {
      const val = options[optKey]?.trim();
      if (options[optKey] === undefined) {
        errors.push(
          makeErrorDetail(qField, `${qLabel}: Option ${optKey} is missing.`)
        );
      } else if (!val) {
        errors.push(
          makeErrorDetail(
            qField,
            `${qLabel}: Option ${optKey} cannot be empty.`
          )
        );
      } else if (val.length > MAX_OPTION_LEN) {
        errors.push(
          makeErrorDetail(
            qField,
            `${qLabel}: Option ${optKey} exceeds ${MAX_OPTION_LEN} characters.`
          )
        );
      }
    }

    if (correctLineCount === 0) {
      errors.push(
        makeErrorDetail(qField, `${qLabel}: CORRECT ANSWER is missing.`)
      );
    } else if (correctLineCount > 1) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: Must have exactly one CORRECT ANSWER.`
        )
      );
    }

    const normalizedCorrect = correctRaw.toUpperCase().trim();
    if (
      correctLineCount === 1 &&
      !['A', 'B', 'C', 'D'].includes(normalizedCorrect)
    ) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: CORRECT ANSWER must be A, B, C, or D (found "${correctRaw || 'empty'}").`
        )
      );
    }

    if (!explanation) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: REASON / explanation is required and cannot be empty.`
        )
      );
    } else if (explanation.length > MAX_EXPLANATION_LEN) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: REASON exceeds ${MAX_EXPLANATION_LEN} characters.`
        )
      );
    }

    if (topicLine.length > MAX_TOPIC_LEN) {
      errors.push(
        makeErrorDetail(
          qField,
          `${qLabel}: TOPIC exceeds ${MAX_TOPIC_LEN} characters.`
        )
      );
    }

    if (questionText) {
      const hash = computeQuestionHash(questionText);
      const existingIndex = seenHashes.get(hash);
      if (existingIndex !== undefined) {
        errors.push(
          makeErrorDetail(
            qField,
            `${qLabel}: Duplicate of Question ${existingIndex} within the same file.`
          )
        );
      } else {
        seenHashes.set(hash, i + 1);
      }
    }

    parsedQuestions.push({
      question_number: i + 1,
      question_text: questionText,
      option_a: (options.A || '').trim(),
      option_b: (options.B || '').trim(),
      option_c: (options.C || '').trim(),
      option_d: (options.D || '').trim(),
      correct_option: (['A', 'B', 'C', 'D'].includes(normalizedCorrect)
        ? normalizedCorrect
        : 'A') as QuestionOption,
      explanation,
      topic: topicLine ? topicLine.slice(0, MAX_TOPIC_LEN) : null,
    });
  }

  if (errors.length > 0) {
    throw new AppError(errors[0].message || 'Malformed question bank file.', 400, errors);
  }

  return parsedQuestions;
}
