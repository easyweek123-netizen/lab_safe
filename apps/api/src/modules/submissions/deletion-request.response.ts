import type { DeletionRequest as DeletionRequestResponse } from '@labsafe/shared';
import type { DeletionRequest } from '../instruments/deletion-request.entity';

/** The author's view of their deletion request (S05.4 API contract): never the review columns. */
export function toDeletionRequestResponse(
  request: Pick<DeletionRequest, 'id' | 'status' | 'requestedAt'>,
): DeletionRequestResponse {
  return {
    id: request.id,
    status: request.status,
    requestedAt: request.requestedAt.toISOString(),
  };
}
