// The texts of the assistant screen, word for word from E07 open questions 3 and 8 and S07.1.

/** The description under the question box (S07.1 AC1, E07 open question 8). */
export const PRIVACY_LINE =
  "Your question is sent to an external AI service. Don't include personal details.";

/** Shown with every answer and every "I don't know", never with the busy text (open question 4). */
export const CHECK_THE_PAGE_NOTE = 'Always check the safety page and ask the responsible person.';

/** The reply when no approved page answers the question (S07.1 AC3). */
export const UNKNOWN_REPLY =
  "I don't know. None of the approved safety pages answers this question.";

/** The one `alert` for every failure (S07.1 AC9). */
export const BUSY_MESSAGE = 'The assistant is busy. Try again later.';

/** Next to the box for an empty or only-spaces question (S07.1 AC7). */
export const EMPTY_QUESTION_MESSAGE = 'Type a question.';

/** In the live region while the reply is coming (S07.1 AC8). */
export const LOADING_MESSAGE = 'Searching the safety pages…';
