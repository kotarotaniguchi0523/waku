import { HANDOFF } from './handoff.js';

// Some browsers dispatch a second download event without `downloadRequest`.
const isExternalLink = (element: Element | null | undefined) => {
  const anchor = element?.closest('a, area');
  return (
    !!anchor &&
    (anchor.hasAttribute('download') ||
      !!anchor.getAttribute('rel')?.split(/\s+/).includes('external'))
  );
};

/**
 * Navigations the router does not take part in. `own` says whether the
 * router itself asked for this one.
 */
export function isLeftToBrowser(event: NavigateEvent, own: boolean): boolean {
  const { navigationType } = event;
  return (
    // A document load the router asked for.
    event.info === HANDOFF ||
    // React uses a same-URL navigation to show its transition indicator.
    event.info === 'react-transition' ||
    !event.canIntercept ||
    event.downloadRequest !== null ||
    !!event.formData ||
    // The author asked for a document load, for example to sign out.
    isExternalLink(event.sourceElement) ||
    (!own &&
      (navigationType === 'reload' ||
        // External history updates own their content.
        (event.destination.sameDocument &&
          (navigationType === 'push' || navigationType === 'replace'))))
  );
}
