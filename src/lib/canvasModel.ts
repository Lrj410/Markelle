/** Minimal canvas board stored as JSON under vault `.markelle/canvas/`. */

export type CanvasCardKind = "text" | "note";

export interface CanvasCard {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  kind?: CanvasCardKind;
  /** Absolute or vault-relative note path when kind === "note". */
  notePath?: string;
}

export interface CanvasDoc {
  version: 1;
  cards: CanvasCard[];
  updatedAt: number;
}

export function emptyCanvas(): CanvasDoc {
  return { version: 1, cards: [], updatedAt: Date.now() };
}

export function parseCanvas(raw: string): CanvasDoc {
  try {
    const v = JSON.parse(raw) as CanvasDoc;
    if (v?.version !== 1 || !Array.isArray(v.cards)) return emptyCanvas();
    return {
      version: 1,
      cards: v.cards.map((c, i) => {
        const kind: CanvasCardKind = c.kind === "note" ? "note" : "text";
        return {
          id: String(c.id ?? `c${i}`),
          x: Number(c.x) || 0,
          y: Number(c.y) || 0,
          w: Math.max(120, Number(c.w) || 200),
          h: Math.max(80, Number(c.h) || 120),
          text: String(c.text ?? ""),
          kind,
          notePath: kind === "note" ? String(c.notePath ?? "") : undefined,
        };
      }),
      updatedAt: Number(v.updatedAt) || Date.now(),
    };
  } catch {
    return emptyCanvas();
  }
}

export function newCard(partial?: Partial<CanvasCard>): CanvasCard {
  const kind: CanvasCardKind = partial?.kind === "note" ? "note" : "text";
  return {
    id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    x: 40 + Math.random() * 80,
    y: 40 + Math.random() * 80,
    w: kind === "note" ? 240 : 220,
    h: kind === "note" ? 120 : 140,
    text: "",
    notePath: kind === "note" ? "" : undefined,
    ...partial,
    kind,
  };
}
