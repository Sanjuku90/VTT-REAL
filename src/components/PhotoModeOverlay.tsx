import { useRef, useState } from 'react';

interface PhotoModeOverlayProps {
  onOrbit: (dYaw: number, dPitch: number, dZoom?: number) => void;
  onExit: () => void;
}

export function PhotoModeOverlay({ onOrbit, onExit }: PhotoModeOverlayProps) {
  const [hideUi, setHideUi] = useState(false);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <div
      className="fixed inset-0 z-20 cursor-grab select-none active:cursor-grabbing"
      onPointerDown={(e) => {
        dragRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current = { x: e.clientX, y: e.clientY };
        onOrbit(-dx * 0.008, dy * 0.006, 0);
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerLeave={() => {
        dragRef.current = null;
      }}
      onWheel={(e) => {
        onOrbit(0, 0, Math.sign(e.deltaY) * 0.55);
      }}
    >
      {!hideUi && (
        <div
          className="hud-plate fixed bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-2.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="mr-1 text-xs font-semibold text-[#E6B34B] uppercase">Mode Photo</span>
          <button
            type="button"
            onClick={() => onOrbit(-0.35, 0, 0)}
            className="cursor-pointer rounded-md bg-white/10 px-2.5 py-1 text-xs font-bold text-[#F6F1E7] hover:bg-white/20"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => onOrbit(0.35, 0, 0)}
            className="cursor-pointer rounded-md bg-white/10 px-2.5 py-1 text-xs font-bold text-[#F6F1E7] hover:bg-white/20"
          >
            →
          </button>
          <button
            type="button"
            onClick={() => onOrbit(0, 0, -0.8)}
            className="cursor-pointer rounded-md bg-white/10 px-2.5 py-1 text-xs font-bold text-[#F6F1E7] hover:bg-white/20"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => onOrbit(0, 0, 0.8)}
            className="cursor-pointer rounded-md bg-white/10 px-2.5 py-1 text-xs font-bold text-[#F6F1E7] hover:bg-white/20"
          >
            -
          </button>
          <button
            type="button"
            onClick={() => setHideUi(true)}
            className="cursor-pointer rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#F6F1E7] hover:bg-white/20"
          >
            Masquer
          </button>
          <button
            type="button"
            onClick={onExit}
            className="cursor-pointer rounded-md bg-[#E8632B] px-3 py-1 text-xs font-bold text-[#F6F1E7] hover:bg-[#F07139]"
          >
            Retour
          </button>
        </div>
      )}

      {hideUi && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setHideUi(false)}
          className="hud-plate fixed right-4 bottom-4 cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold text-[#F6F1E7] opacity-70 hover:opacity-100"
        >
          Afficher contrôles
        </button>
      )}
    </div>
  );
}
