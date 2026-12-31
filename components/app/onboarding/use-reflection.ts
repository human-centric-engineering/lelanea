'use client';

import * as React from 'react';

import type { DiscoveryAnswer, DiscoveryBranch } from '@/lib/app/onboarding/discovery';

/** What is in the box: the words as typed, and the yes or no where there is one. */
export interface ReflectionDraft {
  words: string;
  branch?: DiscoveryBranch;
}

/**
 * What a person has typed and not saved, by person and question, since the page
 * loaded. Going back, skipping or opening another question takes the box away,
 * and nobody should lose a paragraph to that. It lives as long as the page does:
 * a reload clears it, and nothing here reaches the server.
 */
const unsaved = new Map<string, ReflectionDraft>();
const keyOf = (userId: string, questionId: string) => `${userId} ${questionId}`;

/** For tests: forget everything typed and not saved. */
export function forgetReflections(): void {
  unsaved.clear();
}

/** What `userId` typed for `questionId` and has not saved, if anything. */
export function unsavedReflection(userId: string, questionId: string): ReflectionDraft | undefined {
  return unsaved.get(keyOf(userId, questionId));
}

/** It has been saved from outside its own box. */
export function settleReflection(userId: string, questionId: string): void {
  unsaved.delete(keyOf(userId, questionId));
}

export interface UseReflection extends ReflectionDraft {
  /** Typed earlier, and brought back unsaved. */
  restored: boolean;
  /** It says something other than what is saved. */
  changed: boolean;
  change: (part: Partial<ReflectionDraft>) => void;
  /** The words are saved: nothing is left to keep here. */
  settle: () => void;
}

/**
 * One question's reflection as it is being written: what was typed here before
 * and not saved, else the saved answer, else nothing.
 *
 * This is the one place a keystroke lands, so saving unfinished text as someone
 * writes (t-208) belongs in `change`, and reading it back in the first state.
 */
export function useReflection(
  userId: string,
  questionId: string,
  saved: DiscoveryAnswer | undefined
): UseReflection {
  const key = keyOf(userId, questionId);
  const [draft, setDraft] = React.useState<ReflectionDraft>(
    () => unsaved.get(key) ?? { words: saved?.words ?? '', branch: saved?.branch }
  );
  const [restored, setRestored] = React.useState(() => unsaved.has(key));

  const differs = (next: ReflectionDraft): boolean =>
    next.words.trim() !== (saved?.words ?? '') || next.branch !== saved?.branch;

  const change = (part: Partial<ReflectionDraft>): void => {
    const next = { ...draft, ...part };
    setDraft(next);
    if (differs(next)) {
      unsaved.set(key, next);
    } else {
      unsaved.delete(key);
      setRestored(false);
    }
  };

  const settle = (): void => {
    settleReflection(userId, questionId);
    setRestored(false);
  };

  return { ...draft, restored, changed: differs(draft), change, settle };
}
