import type { GameState, Position } from "@mare/engine";
import { useEffect, useRef } from "react";
import type { CameraFocus } from "../state/uiReducer.ts";
import { MapRenderer } from "./MapRenderer.ts";

interface MapViewProps {
  readonly game: GameState;
  readonly selectedUnitId: string | null;
  readonly focus: CameraFocus | null;
  readonly zoomRequest: { readonly step: number; readonly id: number } | null;
  readonly preview: Position | null;
  readonly onTileTap: (position: Position) => void;
  readonly onUnitDrag: (position: Position) => void;
  readonly onTileHold: (position: Position) => void;
}

/**
 * Ponte entre o React e o PixiJS: cria o renderizador uma vez e o atualiza
 * quando o estado muda. Os efeitos aqui só controlam o canvas.
 */
export const MapView = ({ game, selectedUnitId, preview, focus, zoomRequest, onTileTap, onUnitDrag, onTileHold }: MapViewProps) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const tapRef = useRef(onTileTap);
  const dragRef = useRef(onUnitDrag);
  const holdRef = useRef(onTileHold);
  const latest = useRef({ game, selectedUnitId, preview, focus });

  useEffect(() => {
    tapRef.current = onTileTap;
    dragRef.current = onUnitDrag;
    holdRef.current = onTileHold;
    latest.current = { game, selectedUnitId, preview, focus };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return;
    let cancelled = false;

    const start = async (): Promise<void> => {
      const renderer = await MapRenderer.create(host, {
        onTileTap: (position) => tapRef.current(position),
        onUnitDrag: (position) => dragRef.current(position),
        onTileHold: (position) => holdRef.current(position)
      });
      if (cancelled) {
        renderer.destroy();
        return;
      }
      rendererRef.current = renderer;
      renderer.update(latest.current);
      const current = latest.current.focus;
      if (current !== null) renderer.centerOn(current.position);
    };
    void start();

    return () => {
      cancelled = true;
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.update({ game, selectedUnitId, preview });
  }, [game, selectedUnitId, preview]);

  useEffect(() => {
    if (focus !== null) rendererRef.current?.centerOn(focus.position);
  }, [focus]);

  useEffect(() => {
    if (zoomRequest !== null) rendererRef.current?.zoomBy(zoomRequest.step);
  }, [zoomRequest]);

  return <div className="map" ref={hostRef} />;
};
