/** DOM label elements keyed by body id; positioned imperatively by the render loop. */
export const labelElements = new Map<number, HTMLDivElement>();

/** Reference-grid ring labels: DOM elements and the ring radii (simulation units) they annotate. */
export const ringLabelElements: (HTMLDivElement | null)[] = [];
export const gridInfo: { radii: number[] } = { radii: [] };
export const MAX_RING_LABELS = 8;
