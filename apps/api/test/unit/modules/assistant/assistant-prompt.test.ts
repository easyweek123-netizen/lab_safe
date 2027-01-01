import { describe, expect, it } from 'vitest';
import { SYSTEM_PROMPT, TOOL_NAMES } from '../../../../src/modules/assistant/assistant-prompt';

describe('SYSTEM_PROMPT', () => {
  it('S07.4 AC4 tells the model that every reply is a tool call, ending with give_answer (B1)', () => {
    expect(SYSTEM_PROMPT).toContain('Every reply is a tool call; never reply with text alone.');
    expect(SYSTEM_PROMPT).toContain(`Finish by calling ${TOOL_NAMES.answer}`);
  });

  it('S07.4 AC4 asks for plain text only inside give_answer, not as the reply (B1)', () => {
    expect(SYSTEM_PROMPT).toContain(
      `Write the answer in ${TOOL_NAMES.answer}'s "answer" as plain text`,
    );
    expect(SYSTEM_PROMPT).not.toContain('3. Write plain text');
  });
});
