import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MoveHorizontal } from 'lucide-react';

interface BeforeAfterSliderProps {
  beforeUrl: string;
  afterUrl: string;
  title: string;
}

export function BeforeAfterSlider({ beforeUrl, afterUrl, title }: BeforeAfterSliderProps) {
  const { t } = useTranslation();
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  function updateFromClientX(clientX: number) {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.max(0, Math.min(100, Math.round(pct))));
  }

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) {
            updateFromClientX(e.clientX);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="relative w-full aspect-[16/10] overflow-hidden rounded-2xl border border-[#E2D9C5] dark:border-[#2C3834] bg-[#EFE7D6] dark:bg-[#242E2B] select-none cursor-ew-resize"
      >
        {/* After image (base layer) */}
        <img
          src={afterUrl}
          alt={`${title} — ${t('resolved.afterLabel')}`}
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />

        {/* Before image (clipped overlay) */}
        <img
          src={beforeUrl}
          alt={`${title} — ${t('resolved.beforeLabel')}`}
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />

        {/* Labels */}
        <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-lg bg-[#303D3A]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFFDF8]">
          {t('resolved.beforeLabel')}
        </span>
        <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-lg bg-[#286D67]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFFDF8]">
          {t('resolved.afterLabel')}
        </span>

        {/* Divider line + handle */}
        <div
          style={{ left: `${position}%` }}
          className="pointer-events-none absolute inset-y-0 -translate-x-1/2 w-0.5 bg-[#FFFDF8] shadow-[0_0_6px_rgba(48,61,58,0.5)]"
          aria-hidden="true"
        >
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-[#E2D9C5] bg-[#FFFDF8] text-[#303D3A] shadow-md">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Accessible keyboard range control */}
      <div className="flex items-center gap-3 px-0.5">
        <span className="text-[11px] text-[#6E7D78] shrink-0">{t('resolved.compareHint')}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={position}
          aria-label={t('resolved.sliderAriaLabel')}
          onChange={(e) => setPosition(Number(e.target.value))}
          className="w-full accent-[#286D67] h-1.5 cursor-pointer"
        />
      </div>
    </div>
  );
}
