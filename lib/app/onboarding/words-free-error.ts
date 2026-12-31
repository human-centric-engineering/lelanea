/**
 * An error from handling someone's reflection, fit for a log (f-introduction
 * t-208). `handleAPIError` logs what it is given, and a database error's message
 * can quote the value being written, which here is what the person wrote.
 */

import { APIError, ErrorCodes } from '@/lib/api/errors';

/** What an error may say in a log: what kind it was. */
export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/** `error`, unless it could quote the words: then what kind it was, and no more. */
export function withoutWords(error: unknown): APIError {
  return error instanceof APIError
    ? error
    : new APIError(
        `A reflection could not be read or kept (${errorName(error)})`,
        ErrorCodes.INTERNAL_ERROR
      );
}
