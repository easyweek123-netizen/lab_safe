import type { MigrationInterface } from 'typeorm';
import { CreateLabRooms1793232000000 } from './1793232000000-CreateLabRooms';
import { CreateUsersAndSessions1795521437455 } from './1795521437455-CreateUsersAndSessions';
import { CreateSafetyPageTables1795541562254 } from './1795541562254-CreateSafetyPageTables';
import { AddReviewAndPublishing1795653173748 } from './1795653173748-AddReviewAndPublishing';
import { AddOneOpenUpdateIndex1795702553949 } from './1795702553949-AddOneOpenUpdateIndex';
import { CreateDeletionRequests1795722427001 } from './1795722427001-CreateDeletionRequests';
import { CreateAssistantUsage1798075035491 } from './1798075035491-CreateAssistantUsage';

/**
 * Every migration, oldest first. An explicit list, no file globs: later epics append their
 * migrations here, so the CLI, the app and `prepare-test-db` always run the same set.
 */
export const ALL_MIGRATIONS: Array<new () => MigrationInterface> = [
  CreateLabRooms1793232000000,
  CreateUsersAndSessions1795521437455,
  CreateSafetyPageTables1795541562254,
  AddReviewAndPublishing1795653173748,
  AddOneOpenUpdateIndex1795702553949,
  CreateDeletionRequests1795722427001,
  CreateAssistantUsage1798075035491,
];
