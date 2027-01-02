import { isSameOrigin } from '../client-core-utils/route-url.js';
import type { Outcome } from './frame.js';
import { ignoreResult } from './promises.js';

/** Marks a navigation the router hands to the browser as a document load. */
export const HANDOFF = { wakuHandoff: true } as const;

/**
 * Loads the destination as a document: a redirect out of the app, or the
 * requested URL itself when the client is out of date. `push` adds a history
 * entry; otherwise the current one is replaced.
 */
export function handOff(
  outcome: Extract<Outcome, { kind: 'leave' | 'reload' }>,
  push: boolean,
) {
  if (outcome.kind === 'leave' && !isSameOrigin(outcome.location)) {
    // Cross-origin loads use `location` for browser compatibility.
    if (push) {
      window.location.assign(outcome.location.href);
    } else {
      window.location.replace(outcome.location.href);
    }
    return;
  }
  // Same origin: tagged, so the router's listener lets the browser load it.
  if (outcome.kind === 'reload' && outcome.url.href === window.location.href) {
    // A same-URL fragment navigation would not reload the document.
    ignoreResult(window.navigation.reload({ info: HANDOFF }));
    return;
  }
  ignoreResult(
    window.navigation.navigate(
      outcome.kind === 'leave' ? outcome.location.href : outcome.url.href,
      { info: HANDOFF, history: push ? 'push' : 'replace' },
    ),
  );
}
