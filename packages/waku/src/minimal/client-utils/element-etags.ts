import {
  ETAGS_ID,
  IMMUTABLE_ETAG,
  isValidEtag,
} from '../../lib/utils-isomorphic/etags.js';
import type { Etag, Etags } from '../../lib/utils-isomorphic/etags.js';

type Elements = Readonly<Record<string | symbol, unknown>>;

type SlotEtags = {
  epoch?: number;
  tags: Map<string | symbol, Etag>;
  stale?: Set<string | symbol>;
};

let etagEpoch = 0;

export function getEtagEpoch(): number {
  return etagEpoch;
}

export function invalidateEtags(): void {
  ++etagEpoch;
}

const slotEtagsByElements = new WeakMap<Elements, SlotEtags>();

const ensureSlotEtags = (elements: Elements): SlotEtags => {
  let slotEtags = slotEtagsByElements.get(elements);
  if (!slotEtags) {
    slotEtags = { tags: new Map() };
    if (import.meta.env?.DEV) {
      slotEtags.epoch = etagEpoch;
    }
    slotEtagsByElements.set(elements, slotEtags);
  }
  return slotEtags;
};

/** Whether the server delivered the element under `slotId` as immutable. */
export function isImmutableElement(
  elements: Elements,
  slotId: string,
): boolean {
  return slotEtagsByElements.get(elements)?.tags.get(slotId) === IMMUTABLE_ETAG;
}

const readEtags = (slotEtags: SlotEtags): Etags => {
  const stale = import.meta.env?.DEV && slotEtags.stale;
  return Object.fromEntries(
    stale && stale.size
      ? [...slotEtags.tags].filter(([key]) => !stale.has(key))
      : slotEtags.tags,
  );
};

export function getEtagReader(elements: Elements): () => Etags {
  const slotEtags = slotEtagsByElements.get(elements);
  let cached: Etags | undefined;
  return () =>
    slotEtags && (!import.meta.env?.DEV || slotEtags.epoch === etagEpoch)
      ? (cached ??= readEtags(slotEtags))
      : {};
}

export function adoptElements(data: Elements, epoch?: number): Elements {
  const elements = Object.fromEntries(
    Object.entries(data).filter(([key]) => !key.startsWith('_')),
  );
  const etags = (data[ETAGS_ID] as Record<string, unknown> | undefined) ?? {};
  const slotEtags = ensureSlotEtags(elements);
  if (import.meta.env?.DEV && epoch !== undefined) {
    slotEtags.epoch = epoch;
  }
  for (const [slotId, etag] of Object.entries(etags)) {
    if (Object.hasOwn(elements, slotId) && isValidEtag(etag)) {
      slotEtags.tags.set(slotId, etag);
    }
  }
  return elements;
}

const copyElement = (
  target: Record<string | symbol, unknown>,
  source: Elements,
  key: string | symbol,
): void => {
  target[key] = source[key];
  const sourceEtags = slotEtagsByElements.get(source);
  const etag = sourceEtags?.tags.get(key);
  if (!sourceEtags || etag === undefined) {
    const targetEtags = slotEtagsByElements.get(target);
    targetEtags?.tags.delete(key);
    if (import.meta.env?.DEV) {
      targetEtags?.stale?.delete(key);
    }
  } else {
    const targetEtags = ensureSlotEtags(target);
    targetEtags.tags.set(key, etag);
    if (!import.meta.env?.DEV) {
      return;
    }
    if (sourceEtags.epoch !== etagEpoch || sourceEtags.stale?.has(key)) {
      (targetEtags.stale ??= new Set()).add(key);
    } else {
      targetEtags.stale?.delete(key);
    }
  }
};

/**
 * Returns a new record with the entries of `b` over those of `a`, keeping the
 * etags each value arrived with. Combine records with this rather than a
 * spread or `Object.assign`, which drop them. With `filter`, only the
 * keys of `b` it accepts are taken.
 */
export function combineElements(
  a: Elements,
  b: Elements,
  options?: { filter?: (key: string | symbol) => boolean },
): Elements {
  const filter = options?.filter;
  const combined: Record<string | symbol, unknown> = {};
  for (const key of Reflect.ownKeys(a)) {
    copyElement(combined, a, key);
  }
  for (const key of Reflect.ownKeys(b)) {
    if (!filter || filter(key)) {
      copyElement(combined, b, key);
    }
  }
  return combined;
}
