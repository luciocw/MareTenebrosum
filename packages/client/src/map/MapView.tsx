import type { GameState, Position } from "@mare/engine";
import { useEffect, useRef } from "react";
import type { CameraFocus } from "../state/uiReducer.ts";
import { MapRenderer } from "./MapRenderer.ts";

interface MapViewProps {
  readonly game: GameState;
  readonly selectedUnitId: string | null;
  readonly focus: CameraFocus | null;
  readonly zoomRequest: { readonly step: number; readonly id: number } | null;
  readonly onTileTap: (position: Position) => void;
}

/**
 * Ponte entre o React e o PixiJS: cria o renderizador uma vez e o atualiza
 * quando o estado muda. Os efeitos aqui só controlam o canvas.
 */
export const MapView = ({ game, selectedUnitId, focus, zoomRequest, onTileTap }: MapViewProps) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<MapRenderer | null>(null);
  const tapRef = useRef(onTileTap);
  const latest = useRef({ game, selectedUnitId, focus });

  useEffect(() => {
    tapRef.current = onTileTap;
    latest.current = { game, selectedUnitId, focus };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return;
    let cancelled = false;

    const start = async (): Promise<void> => {
      const renderer = await MapRenderer.create(host, { onTileTap: (position) => tapRef.current(position) });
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
    rendererRef.current?.update({ game, selectedUnitId });
  }, [game, selectedUnitId]);

  useEffect(() => {
    if (focus !== null) rendererRef.current?.centerOn(focus.position);
  }, [focus]);

  useEffect(() => {
    if (zoomRequest !== null) rendererRef.current?.zoomBy(zoomRequest.step);
  }, [zoomRequest]);

  return <div className="map" ref={hostRef} />;
};
