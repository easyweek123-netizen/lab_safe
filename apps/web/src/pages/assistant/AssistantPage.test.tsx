import { QUESTION_MAX, type AssistantReply } from '@labsafe/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ASSISTANT_ASK,
  assistantAnswerFixture,
  assistantAskHandler,
  assistantUnknownFixture,
  errorResponse,
  glovesQuestion,
  publishedPageFixture,
  publishedPageHandler,
  server,
} from '../../test/msw';
import { renderApp } from '../../test/render';

const BOX = 'Your question';
const PRIVACY = "Your question is sent to an external AI service. Don't include personal details.";
const NOTE = 'Always check the safety page and ask the responsible person.';
const UNKNOWN = "I don't know. None of the approved safety pages answers this question.";
const BUSY = 'The assistant is busy. Try again later.';
const LOADING = 'Searching the safety pages…';

/** Every question sent to `POST /api/assistant/ask`, each answered by `answer`. */
function recordQuestions(
  answer: () => Response | Promise<Response> = () => HttpResponse.json(assistantAnswerFixture),
) {
  const sent: unknown[] = [];
  server.use(
    http.post(ASSISTANT_ASK, async ({ request }) => {
      sent.push(await request.json());
      return answer();
    }),
  );
  return sent;
}

/** A reply the test releases by hand, so the loading state can be checked. */
function heldReply() {
  let release: (reply: AssistantReply) => void = () => undefined;
  const reply = new Promise<AssistantReply>((resolve) => {
    release = resolve;
  });
  return {
    answer: async () => HttpResponse.json(await reply),
    release: (value: AssistantReply) => release(value),
  };
}

/** The one live region that holds the loading text and the reply. */
function liveRegion(): HTMLElement {
  return screen.getByRole('status');
}

async function openAssistant() {
  const app = renderApp('/assistant');
  await screen.findByRole('heading', { level: 1, name: 'Ask the safety assistant' });
  return app;
}

async function ask(user: ReturnType<typeof renderApp>['user'], question: string) {
  const box = screen.getByRole('textbox', { name: BOX });
  await user.clear(box);
  await user.type(box, question);
  await user.click(screen.getByRole('button', { name: 'Ask' }));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Assistant page', () => {
  it('S07.1 AC1 shows h1, the labelled box with the privacy line as its description, and "Ask", for an anonymous visitor', async () => {
    await openAssistant();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const box = screen.getByRole('textbox', { name: BOX });
    expect(box.tagName).toBe('TEXTAREA');
    expect(box).toHaveAccessibleDescription(PRIVACY);
    expect(screen.getByRole('button', { name: 'Ask' })).toBeInTheDocument();
    // Before asking: no reply, no alert, nothing in the live region.
    expect(liveRegion()).toHaveTextContent('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  it('S07.1 AC1 opens from the header link "Ask the assistant" on the search page', async () => {
    const { user, router } = renderApp('/');

    const banner = screen.getByRole('banner');
    await user.click(within(banner).getByRole('link', { name: 'Ask the assistant' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ask the safety assistant' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/assistant');
  });

  it('S07.1 AC2 shows "You asked", h2 "Answer" naming the gloves, the source link and the note', async () => {
    const sent = recordQuestions();
    const { user, router } = await openAssistant();

    await ask(user, glovesQuestion);

    const region = liveRegion();
    expect(
      await within(region).findByRole('heading', { level: 2, name: 'Answer' }),
    ).toBeInTheDocument();
    expect(within(region).getByText(`You asked: ${glovesQuestion}`)).toBeInTheDocument();
    expect(within(region).getByText(/Heat-resistant gloves/)).toBeInTheDocument();
    expect(within(region).getByRole('heading', { level: 2, name: 'Sources' })).toBeInTheDocument();
    const link = within(region).getByRole('link', { name: 'Hot plate stirrer Rhine' });
    expect(link).toHaveAttribute('href', '/instruments/hot-plate-stirrer-rhine');
    expect(within(region).getByText(NOTE)).toBeInTheDocument();
    expect(sent).toEqual([{ question: glovesQuestion }]);
    // The question never goes into the address.
    expect(router.state.location.pathname).toBe('/assistant');
    expect(router.state.location.search).toBe('');
  });

  it('S07.1 AC2 sends the trimmed question and shows that one in "You asked"', async () => {
    const sent = recordQuestions();
    const { user } = await openAssistant();

    await ask(user, `   ${glovesQuestion}   `);

    expect(await screen.findByText(`You asked: ${glovesQuestion}`)).toBeInTheDocument();
    expect(sent).toEqual([{ question: glovesQuestion }]);
  });

  it('S07.1 AC3 shows "I don\'t know" with the note and no link', async () => {
    server.use(assistantAskHandler(assistantUnknownFixture));
    const { user } = await openAssistant();

    await ask(user, 'How do I calibrate the zyxwv quantum flux?');

    const region = liveRegion();
    expect(await within(region).findByText(UNKNOWN)).toBeInTheDocument();
    expect(
      within(region).getByText('You asked: How do I calibrate the zyxwv quantum flux?'),
    ).toBeInTheDocument();
    expect(within(region).getByText(NOTE)).toBeInTheDocument();
    expect(within(region).queryByRole('link')).not.toBeInTheDocument();
    expect(within(region).queryByRole('heading', { name: 'Sources' })).not.toBeInTheDocument();
  });

  it('S07.1 AC6 shows HTML, a Markdown link and an image as typed, with line breaks, and only the source links', async () => {
    const markup =
      '<b>Wear gloves</b> <a href="https://evil.test">click</a>\n[a link](https://evil.test)\n![an image](https://evil.test/x.png)\n<img src="x" alt="img">';
    server.use(
      assistantAskHandler({
        status: 'answered',
        answer: markup,
        sources: assistantAnswerFixture.status === 'answered' ? assistantAnswerFixture.sources : [],
      }),
    );
    const { user } = await openAssistant();

    await ask(user, `${glovesQuestion} [[fake:markup]]`);

    const region = liveRegion();
    await within(region).findByRole('heading', { level: 2, name: 'Answer' });
    // The answer is one paragraph holding the text as typed, with no element inside it.
    const answer = within(region).getByText(
      (_content, element) => element?.tagName === 'P' && element.textContent === markup,
    );
    expect(answer.textContent).toBe(markup);
    expect(answer).toHaveClass('whitespace-pre-line');
    expect(answer.children).toHaveLength(0);
    expect(within(region).queryByRole('img')).not.toBeInTheDocument();
    const links = within(region).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/instruments/hot-plate-stirrer-rhine',
    ]);
  });

  it('S07.1 AC7 shows "Type a question." next to the box, focuses it and sends nothing for an empty box', async () => {
    const sent = recordQuestions();
    const { user } = await openAssistant();

    await user.click(screen.getByRole('button', { name: 'Ask' }));

    const box = screen.getByRole('textbox', { name: BOX });
    expect(await screen.findByText('Type a question.')).toBeInTheDocument();
    expect(box).toHaveAccessibleDescription(expect.stringContaining('Type a question.'));
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('S07.1 AC7 treats only spaces as empty, also on Enter', async () => {
    const sent = recordQuestions();
    const { user } = await openAssistant();

    const box = screen.getByRole('textbox', { name: BOX });
    await user.type(box, '    {Enter}');

    expect(await screen.findByText('Type a question.')).toBeInTheDocument();
    expect(box).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('S07.1 AC7 the box holds at most 500 characters, typed or pasted', async () => {
    const { user } = await openAssistant();
    const box = screen.getByRole('textbox', { name: BOX });

    expect(box).toHaveAttribute('maxLength', String(QUESTION_MAX));
    await user.click(box);
    await user.paste('a'.repeat(QUESTION_MAX + 20));
    expect(box).toHaveValue('a'.repeat(QUESTION_MAX));
    await user.type(box, 'bbb');
    expect(box).toHaveValue('a'.repeat(QUESTION_MAX));
  });

  it("S07.1 AC7 shows the server's question message next to the box for a 400, not the alert", async () => {
    server.use(
      http.post(ASSISTANT_ASK, () =>
        HttpResponse.json(
          {
            statusCode: 400,
            code: 'VALIDATION_FAILED',
            message: 'Validation failed',
            fields: [{ path: 'question', message: 'Use at most 500 characters.' }],
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = await openAssistant();

    await ask(user, glovesQuestion);

    const box = screen.getByRole('textbox', { name: BOX });
    await waitFor(() =>
      expect(box).toHaveAccessibleDescription(
        expect.stringContaining('Use at most 500 characters.'),
      ),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(box).toHaveValue(glovesQuestion);
  });

  it('S07.1 AC8 shows the loading text, makes "Ask" aria-disabled and sends no second question while waiting', async () => {
    const held = heldReply();
    const sent = recordQuestions(held.answer);
    const { user } = await openAssistant();

    await ask(user, glovesQuestion);

    await waitFor(() => expect(liveRegion()).toHaveTextContent(LOADING));
    const button = screen.getByRole('button', { name: 'Ask' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    await user.click(button);
    await user.type(screen.getByRole('textbox', { name: BOX }), '{Enter}');
    expect(sent).toHaveLength(1);

    held.release(assistantAnswerFixture);

    expect(
      await within(liveRegion()).findByRole('heading', { level: 2, name: 'Answer' }),
    ).toBeInTheDocument();
    expect(liveRegion()).not.toHaveTextContent(LOADING);
    expect(button).not.toHaveAttribute('aria-disabled');
    expect(sent).toHaveLength(1);
  });

  it('S07.1 AC8 a second question and its reply replace the earlier ones', async () => {
    let calls = 0;
    recordQuestions(() => {
      calls += 1;
      return HttpResponse.json(calls === 1 ? assistantAnswerFixture : assistantUnknownFixture);
    });
    const { user } = await openAssistant();

    await ask(user, glovesQuestion);
    await screen.findByRole('link', { name: 'Hot plate stirrer Rhine' });

    await ask(user, 'What is the zyxwv flux?');

    const region = liveRegion();
    expect(await within(region).findByText(UNKNOWN)).toBeInTheDocument();
    expect(within(region).getByText('You asked: What is the zyxwv flux?')).toBeInTheDocument();
    expect(within(region).queryByText(`You asked: ${glovesQuestion}`)).not.toBeInTheDocument();
    expect(within(region).queryByRole('link')).not.toBeInTheDocument();
    expect(within(region).getAllByText(NOTE)).toHaveLength(1);
  });

  it.each([
    ['a 500', () => errorResponse(500, 'INTERNAL_ERROR', 'Something went wrong.')],
    ['a 429', () => HttpResponse.json({ message: 'busy' }, { status: 429 })],
    ['offline', () => HttpResponse.error()],
    ['a body outside the contract', () => HttpResponse.json({ status: 'answered', answer: '' })],
  ])(
    'S07.1 AC9 shows the busy alert for %s, with no answer and no note, keeps the question and lets the student ask again',
    async (_name, failure) => {
      let calls = 0;
      recordQuestions(() => {
        calls += 1;
        return calls === 1 ? failure() : HttpResponse.json(assistantAnswerFixture);
      });
      const { user } = await openAssistant();

      await ask(user, glovesQuestion);

      expect(await screen.findByRole('alert')).toHaveTextContent(BUSY);
      expect(screen.queryByRole('heading', { name: 'Answer' })).not.toBeInTheDocument();
      expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
      expect(liveRegion()).toHaveTextContent('');
      expect(screen.getByRole('textbox', { name: BOX })).toHaveValue(glovesQuestion);

      await user.click(screen.getByRole('button', { name: 'Ask' }));

      expect(
        await screen.findByRole('link', { name: 'Hot plate stirrer Rhine' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('S07.1 AC9 shows the busy alert when no reply arrives within 20 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      http.post(ASSISTANT_ASK, async () => {
        await delay('infinite');
        return HttpResponse.json(assistantAnswerFixture);
      }),
    );
    const { user } = await openAssistant();

    await ask(user, glovesQuestion);
    await waitFor(() => expect(liveRegion()).toHaveTextContent(LOADING));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(19_000);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_500);
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(BUSY);
    expect(liveRegion()).toHaveTextContent('');
    expect(screen.getByRole('textbox', { name: BOX })).toHaveValue(glovesQuestion);
  });

  it('S07.3 AC1 shows the busy alert for 429 ASSISTANT_BUSY, with no answer and no note', async () => {
    const sent = recordQuestions(() => errorResponse(429, 'ASSISTANT_BUSY', BUSY));
    const { user } = await openAssistant();

    await ask(user, glovesQuestion);

    expect(await screen.findByRole('alert')).toHaveTextContent(BUSY);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(sent).toEqual([{ question: glovesQuestion }]);
    expect(screen.queryByRole('heading', { name: 'Answer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sources' })).not.toBeInTheDocument();
    expect(screen.queryByText(UNKNOWN)).not.toBeInTheDocument();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
    expect(liveRegion()).toHaveTextContent('');
    expect(screen.getByRole('textbox', { name: BOX })).toHaveValue(glovesQuestion);
  });

  it('S07.3 AC7 after the busy alert, a search on "/" lists pages and a safety page opens', async () => {
    recordQuestions(() => errorResponse(429, 'ASSISTANT_BUSY', BUSY));
    server.use(publishedPageHandler(publishedPageFixture));
    const { user } = await openAssistant();

    await ask(user, glovesQuestion);
    expect(await screen.findByRole('alert')).toHaveTextContent(BUSY);

    await user.click(screen.getByRole('link', { name: 'LabSafe' }));
    await screen.findByRole('heading', { level: 1, name: 'LabSafe' });
    const box = screen.getByRole('searchbox', { name: 'Search by name, manufacturer or model' });
    await user.type(box, 'evaporator{Enter}');
    expect(await screen.findByRole('status')).toHaveTextContent('3 safety pages');

    await user.click(screen.getByRole('link', { name: 'Rotary evaporator' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Rotary evaporator' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('S07.1 AC12 Enter in the box asks, Shift+Enter adds a line, and the focus stays on the box', async () => {
    const sent = recordQuestions();
    const { user } = await openAssistant();
    const box = screen.getByRole('textbox', { name: BOX });

    await user.click(box);
    await user.keyboard('Which gloves{Shift>}{Enter}{/Shift}for the stirrer?');
    expect(box).toHaveValue('Which gloves\nfor the stirrer?');
    expect(sent).toEqual([]);
    await user.keyboard('{Enter}');

    expect(
      await within(liveRegion()).findByRole('heading', { level: 2, name: 'Answer' }),
    ).toBeInTheDocument();
    expect(sent).toEqual([{ question: 'Which gloves\nfor the stirrer?' }]);
    expect(box).toHaveFocus();
  });

  it('S07.1 AC12 the reply arrives in the polite live region present from the start, and the focus stays on "Ask"', async () => {
    const { user } = await openAssistant();
    const region = liveRegion();
    expect(region).toHaveAttribute('aria-live', 'polite');

    // Past the header's links to the box, by keyboard alone.
    const box = screen.getByRole('textbox', { name: BOX });
    for (let presses = 0; presses < 10 && document.activeElement !== box; presses += 1) {
      await user.tab();
    }
    expect(box).toHaveFocus();
    await user.keyboard(glovesQuestion);
    await user.tab();
    const button = screen.getByRole('button', { name: 'Ask' });
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');

    const link = await within(region).findByRole('link', { name: 'Hot plate stirrer Rhine' });
    expect(liveRegion()).toBe(region);
    expect(button).toHaveFocus();
    await user.tab();
    expect(link).toHaveFocus();
  });
});
