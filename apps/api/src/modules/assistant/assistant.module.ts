import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_CONFIG, type AppConfig, ConfigError } from '../../common/config';
import { InstrumentsModule } from '../instruments/instruments.module';
import { AssistantTools } from './assistant-tools';
import { AssistantUsage } from './assistant-usage.entity';
import { AssistantUsageService } from './assistant-usage.service';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { FakeLlmProvider } from './llm/fake-llm.provider';
import { LLM_PROVIDER, type LlmProvider } from './llm/llm-provider';
import { OpenAiCompatibleProvider } from './llm/openai-compatible.provider';

/** The model `AI_PROVIDER` names: the stand-in, or the real one with its key (S07.4). */
function createLlmProvider(config: AppConfig): LlmProvider {
  switch (config.AI_PROVIDER) {
    case 'fake':
      return new FakeLlmProvider();
    case 'openai-compatible':
      // `loadConfig` refuses `openai-compatible` without a key; this only narrows the type.
      if (config.AI_API_KEY === undefined) {
        throw new ConfigError('Invalid configuration: AI_API_KEY: is required');
      }
      return new OpenAiCompatibleProvider({
        baseUrl: config.AI_BASE_URL,
        apiKey: config.AI_API_KEY,
        model: config.AI_MODEL,
      });
  }
}

/**
 * The AI safety assistant (E07). Reads pages only through `PublishedInstrumentsQuery` from
 * `InstrumentsModule` (E07-D1); the model is chosen by `AI_PROVIDER`. `AssistantUsage` holds
 * the shared hourly count (S07.3).
 */
@Module({
  imports: [InstrumentsModule, TypeOrmModule.forFeature([AssistantUsage])],
  controllers: [AssistantController],
  providers: [
    AssistantTools,
    AssistantService,
    AssistantUsageService,
    { provide: LLM_PROVIDER, inject: [APP_CONFIG], useFactory: createLlmProvider },
  ],
})
export class AssistantModule {}
