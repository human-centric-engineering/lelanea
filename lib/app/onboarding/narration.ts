/**
 * Lelañea reading her welcome statement (f-introduction t-205).
 *
 * Served from our own `public/`, so no outside host learns who is listening
 * and the content security policy's `media-src 'self'` already allows it.
 *
 * `seconds` is the file's own length, written here because nothing is
 * downloaded before play and the length is shown before then. A test reads it
 * out of the file, so a new recording with an old length fails.
 */
export const INVITATION_NARRATION = {
  id: 'invitation-narration',
  src: '/audio/the-invitation.mp3',
  seconds: 336,
} as const;
