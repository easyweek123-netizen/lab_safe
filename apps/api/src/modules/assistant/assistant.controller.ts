import { AskAssistantRequest, type AssistantReply } from '@labsafe/shared';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Public } from '../../common/access';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { AssistantService } from './assistant.service';

/**
 * `POST /api/assistant/ask` (S07.1 API contract): one question, one reply, the same for every
 * caller. It never reads the session, and nothing of the question or the answer is stored.
 */
@Public()
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  /** → 200 `AssistantReply`; a bad `question` is 400 `VALIDATION_FAILED`. */
  @Post('ask')
  @HttpCode(200)
  ask(
    @Body(new ZodValidationPipe(AskAssistantRequest)) body: AskAssistantRequest,
  ): Promise<AssistantReply> {
    return this.assistant.ask(body.question);
  }
}
