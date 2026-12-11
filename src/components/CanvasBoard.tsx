import { useEffect, useRef, useState, type WheelEvent } from "react";
import { emptyCanvas, newCard, parseCanvas, type CanvasDoc } from "../lib/canvasModel";
import { t } from "../lib/i18n";
import { useLocale } from "../hooks/useLocale";
import { useModalFocusTrap } from "../hooks/useModalFocusTrap";
import { IconTrash } from "./ui/icons";

interface Props {
  open: boolean;
  initialJson?: string;
  onClose: () => void;
  onSave: (json: string) => Promise<void>;
  onOpenNote?: (path: string) => void;
}

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;

export function CanvasBoard({ open, initialJson, onClose, onSave, onOpenNote }: Props) {
  useLocale();
  const panelRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<CanvasDoc>(() =>
    initialJson ? parseCanvas(initialJson) : emptyCanvas(),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const dragOffset = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!open) return;
    setDoc(initialJson ? parseCanvas(initialJson) : emptyCanvas());
    setDragId(null);
    setSaving(false);
    setSaveError(null);
    setZoom(1);
  }, [open, initialJson]);

  useModalFocusTrap({
    active: open,
    containerRef: panelRef,
    onEscape: onClose,
    initialFocusSelector: ".btn.primary",
  });

  const bumpZoom = (delta: number) => {
    setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((z + delta) * 10) / 10)));
  };

  const onStageWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    bumpZoom(e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
  };

  if (!open) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={t("canvas.title")}>
      <button type="button" className="modal-backdrop" onClick={onClose} aria-label={t("common.close")} />
      <div className="modal-panel canvas-board-panel" ref={panelRef}>
        <div className="modal-head canvas-board-head">
          <h2 className="canvas-board-title">{t("canvas.title")}</h2>
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              setDoc((d) => ({ ...d, cards: [...d.cards, newCard()], updatedAt: Date.now() }))
            }
          >
            {t("canvas.addText")}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              setDoc((d) => ({
                ...d,
                cards: [...d.cards, newCard({ kind: "note", text: t("canvas.notePlaceholder") })],
                updatedAt: Date.now(),
              }))
            }
          >
            {t("canvas.addNote")}
          </button>
          <div className="canvas-zoom" role="group" aria-label={t("canvas.zoom")}>
            <button type="button" className="btn ghost" onClick={() => bumpZoom(-ZOOM_STEP)} aria-label={t("canvas.zoomOut")}>
              −
            </button>
            <span className="canvas-zoom-label">{Math.round(zoom * 100)}%</span>
            <button type="button" className="btn ghost" onClick={() => bumpZoom(ZOOM_STEP)} aria-label={t("canvas.zoomIn")}>
              +
            </button>
          </div>
          <button
            type="button"
            className="btn primary"
            disabled={saving}
            onClick={() => {
              void (async () => {
                setSaving(true);
                setSaveError(null);
                try {
                  const next = { ...doc, updatedAt: Date.now() };
                  await onSave(JSON.stringify(next, null, 2));
                  setDoc(next);
                } catch (err) {
                  setSaveError(err instanceof Error ? err.message : String(err));
                } finally {
                  setSaving(false);
                }
              })();
            }}
          >
            {t("canvas.save")}
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
        {saveError && (
          <p
            className="canvas-board-error"
            role="alert"
            style={{
              margin: "0 12px 8px",
              color: "var(--danger)",
              fontSize: "0.85rem",
            }}
          >
            {saveError}
          </p>
        )}
        <div
          className="canvas-board-stage"
          onWheel={onStageWheel}
          onPointerMove={(e) => {
            if (!dragId) return;
            const stage = e.currentTarget.getBoundingClientRect();
            const x = Math.max(0, (e.clientX - stage.left) / zoom - dragOffset.current.x);
            const y = Math.max(0, (e.clientY - stage.top) / zoom - dragOffset.current.y);
            setDoc((d) => ({
              ...d,
              cards: d.cards.map((c) => (c.id === dragId ? { ...c, x, y } : c)),
              updatedAt: Date.now(),
            }));
          }}
          onPointerUp={() => setDragId(null)}
          onPointerLeave={() => setDragId(null)}
        >
          <div
            className="canvas-board-world"
            style={{ transform: `scale(${zoom})`, transformOrigin: "0 0" }}
          >
            {doc.cards.map((card) => {
              const isNote = card.kind === "note";
              return (
                <div
                  key={card.id}
                  className={`canvas-card${isNote ? " is-note" : ""}`}
                  style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
                >
                  <div
                    className="canvas-card-handle"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                      const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
                      dragOffset.current = {
                        x: (e.clientX - rect.left) / zoom,
                        y: (e.clientY - rect.top) / zoom,
                      };
                      setDragId(card.id);
                    }}
                  />
                  <button
                    type="button"
                    className="btn ghost canvas-card-delete"
                    aria-label={t("canvas.deleteCard")}
                    title={t("canvas.deleteCard")}
                    onClick={() =>
                      setDoc((d) => ({
                        ...d,
                        cards: d.cards.filter((c) => c.id !== card.id),
                        updatedAt: Date.now(),
                      }))
                    }
                  >
                    <IconTrash size={13} />
                  </button>
                  {isNote ? (
                    <div className="canvas-card-note">
                      <input
                        className="canvas-card-path"
                        value={card.notePath ?? ""}
                        placeholder={t("canvas.notePath")}
                        onChange={(e) => {
                          const notePath = e.target.value;
                          setDoc((d) => ({
                            ...d,
                            cards: d.cards.map((c) =>
                              c.id === card.id ? { ...c, notePath } : c,
                            ),
                          }));
                        }}
                      />
                      <textarea
                        className="canvas-card-text"
                        value={card.text}
                        placeholder={t("canvas.notePlaceholder")}
                        onChange={(e) => {
                          const text = e.target.value;
                          setDoc((d) => ({
                            ...d,
                            cards: d.cards.map((c) =>
                              c.id === card.id ? { ...c, text } : c,
                            ),
                          }));
                        }}
                      />
                      {card.notePath?.trim() && onOpenNote ? (
                        <button
                          type="button"
                          className="btn small canvas-card-open"
                          onClick={() => onOpenNote(card.notePath!.trim())}
                        >
                          {t("canvas.openNote")}
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <textarea
                      className="canvas-card-text"
                      value={card.text}
                      onChange={(e) => {
                        const text = e.target.value;
                        setDoc((d) => ({
                          ...d,
                          cards: d.cards.map((c) =>
                            c.id === card.id ? { ...c, text } : c,
                          ),
                        }));
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
