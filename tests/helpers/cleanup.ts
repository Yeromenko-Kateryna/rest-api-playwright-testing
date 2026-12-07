export type CleanupFailure =
  | 'DELETE_VISIBILITY_UNKNOWN'
  | 'DELETE_FORBIDDEN'
  | 'DELETE_RATE_LIMITED'
  | 'DELETE_TRANSPORT'
  | 'DELETE_UNEXPECTED_STATUS';

export type CleanupOutcome = 'DELETE_CONFIRMED' | 'DELETE_ABSENCE_CONFIRMED' | CleanupFailure;

export function cleanupOutcome(status: number, absenceVisible: boolean): CleanupOutcome {
  switch (status) {
    case 204: return 'DELETE_CONFIRMED';
    case 404: return absenceVisible ? 'DELETE_ABSENCE_CONFIRMED' : 'DELETE_VISIBILITY_UNKNOWN';
    case 403: return 'DELETE_FORBIDDEN';
    case 429: return 'DELETE_RATE_LIMITED';
    default: return 'DELETE_UNEXPECTED_STATUS';
  }
}
