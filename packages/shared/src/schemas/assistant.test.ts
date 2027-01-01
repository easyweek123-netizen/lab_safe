import { describe, expect, it } from 'vitest';
import {
  ANSWER_MAX,
  AskAssistantRequest,
  AssistantReply,
  AssistantSource,
  ErrorCode,
  QUESTION_MAX,
} from '../index';

describe('AskAssistantRequest', () => {
  it('S07.1 AC7 trims the question', () => {
    expect(AskAssistantRequest.parse({ question: '  Which gloves?  ' })).toEqual({
      question: 'Which gloves?',
    });
  });

  it('S07.1 AC7 accepts QUESTION_MAX characters after trimming, also with spaces around', () => {
    expect(QUESTION_MAX).toBe(500);
    const question = 'a'.repeat(QUESTION_MAX);

    expect(AskAssistantRequest.parse({ question: `  ${question}  ` })).toEqual({ question });
  });

  it.each([
    ['an empty question', { question: '' }],
    ['only spaces', { question: '   \n\t ' }],
    ['one character too many', { question: 'a'.repeat(QUESTION_MAX + 1) }],
    ['a missing question', {}],
    ['a number', { question: 42 }],
    ['null', { question: null }],
  ])('S07.1 AC7 refuses %s on the question field', (_case, body) => {
    const result = AskAssistantRequest.safeParse(body);

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['question']);
  });
});

describe('AssistantSource', () => {
  it('S07.1 AC2 parses a slug and a name', () => {
    const source = { slug: 'hot-plate-stirrer-rhine', name: 'Hot plate stirrer Rhine' };

    expect(AssistantSource.parse(source)).toEqual(source);
  });

  it('S07.1 AC2 refuses an empty slug', () => {
    expect(AssistantSource.safeParse({ slug: '', name: 'Hot plate' }).success).toBe(false);
  });
});

describe('AssistantReply', () => {
  const source = { slug: 'hot-plate-stirrer-rhine', name: 'Hot plate stirrer Rhine' };

  it('S07.1 AC2 parses an answer with its sources', () => {
    const reply = { status: 'answered', answer: 'Heat-resistant gloves.', sources: [source] };

    expect(AssistantReply.parse(reply)).toEqual(reply);
  });

  it('S07.1 AC3 parses "unknown" with nothing else', () => {
    expect(AssistantReply.parse({ status: 'unknown' })).toEqual({ status: 'unknown' });
  });

  it('S07.1 AC5 refuses an answer without a source', () => {
    expect(
      AssistantReply.safeParse({ status: 'answered', answer: 'Gloves.', sources: [] }).success,
    ).toBe(false);
  });

  it('S07.1 AC5 refuses an empty answer', () => {
    expect(
      AssistantReply.safeParse({ status: 'answered', answer: '', sources: [source] }).success,
    ).toBe(false);
  });

  it('S07.1 AC6 accepts ANSWER_MAX characters and refuses one more', () => {
    expect(ANSWER_MAX).toBe(4000);
    const reply = (answer: string) => ({ status: 'answered', answer, sources: [source] });

    expect(AssistantReply.safeParse(reply('a'.repeat(ANSWER_MAX))).success).toBe(true);
    expect(AssistantReply.safeParse(reply('a'.repeat(ANSWER_MAX + 1))).success).toBe(false);
  });

  it('S07.1 AC2 refuses an unknown status', () => {
    expect(AssistantReply.safeParse({ status: 'maybe' }).success).toBe(false);
  });
});

describe('ErrorCode ASSISTANT_BUSY', () => {
  it('S07.3 AC1 knows ASSISTANT_BUSY', () => {
    expect(ErrorCode.safeParse('ASSISTANT_BUSY').success).toBe(true);
  });
});
