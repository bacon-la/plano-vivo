import React from 'react';
import type { BlueprintHotspot, BlueprintLevel, GameMode } from '../data/blueprints';

export interface CanvasFeedback {
  type: 'correct' | 'wrong';
  tappedId: string;
  targetId: string;
  pointsDelta?: number;
  timeDelta?: number;
  nonce: number;
}

interface BlueprintCanvasProps {
  level: BlueprintLevel;
  mode: GameMode;
  foundIds: Set<string>;
  selectedStudyId: string | null;
  flashTargetId: string | null;
  wrongTapId: string | null;
  lastCorrectId: string | null;
  feedback: CanvasFeedback | null;
  missedCounts: Record<string, number>;
  disabled?: boolean;
  onSelectHotspot: (hotspot: BlueprintHotspot) => void;
}

export const BlueprintCanvas: React.FC<BlueprintCanvasProps> = ({
  level,
  mode,
  foundIds,
  selectedStudyId,
  flashTargetId,
  wrongTapId,
  lastCorrectId,
  feedback,
  missedCounts,
  disabled = false,
  onSelectHotspot,
}) => {
  const { viewBoxWidth: vw, viewBoxHeight: vh } = level;

  const getCoords = (h: BlueprintHotspot) => ({
    cx: (h.xPct / 100) * vw,
    cy: (h.yPct / 100) * vh,
    hitR: Math.max((h.hitRadiusPct / 100) * vw, 62),
  });

  const handleKeyDown = (e: React.KeyboardEvent, hotspot: BlueprintHotspot) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectHotspot(hotspot);
    }
  };

  const feedbackHotspot = feedback
    ? level.hotspots.find((h) => h.id === feedback.tappedId) ?? null
    : null;
  const feedbackCoords = feedbackHotspot ? getCoords(feedbackHotspot) : null;

  return (
    <div className="relative flex-1 min-h-0 w-full blueprint-grid-bg overflow-hidden flex items-center justify-center p-1.5 sm:p-3 lg:p-4">
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${level.title} — ${level.subtitle}`}
        className="w-full h-full max-w-6xl select-none touch-manipulation"
      >
        <defs>
          {/* Architectural subtle drafting grid inside SVG */}
          <pattern id={`bp-grid-${level.id}`} width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="#1e3a5f"
              strokeWidth="0.7"
              strokeOpacity="0.45"
            />
          </pattern>
          <filter id="teal-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#2dd4bf" floodOpacity="0.6" />
          </filter>
          <filter id="amber-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#f59e0b" floodOpacity="0.75" />
          </filter>
        </defs>

        {/* Drawing Sheet Frame */}
        <rect
          x="12"
          y="12"
          width={vw - 24}
          height={vh - 24}
          rx="6"
          fill={`url(#bp-grid-${level.id})`}
          stroke="#334155"
          strokeWidth="1.5"
        />

        {/* Corner Registration Marks */}
        <g stroke="#475569" strokeWidth="1.5" fill="none">
          <path d="M 22 36 V 22 H 36" />
          <path d={`M ${vw - 36} 22 H ${vw - 22} V 36`} />
          <path d={`M 22 ${vh - 36} V ${vh - 22} H 36`} />
          <path d={`M ${vw - 36} ${vh - 22} H ${vw - 22} V ${vh - 36}`} />
        </g>

        {/* Quiet Sheet Identifier in Top-Left Corner of Blueprint */}
        <g className="font-mono-tech" fill="#64748b" fontSize="12">
          <text x="34" y="38">
            {level.sheetNumber} · {level.scaleLabel}
          </text>
        </g>

        {/* Base Structural Architecture Geometry */}
        <g aria-hidden="true">
          {level.basePaths.map((p, idx) => (
            <path
              key={`base-${idx}`}
              d={p.d}
              fill={p.fill ?? 'none'}
              fillOpacity={p.fillOpacity ?? 1}
              stroke={p.stroke ?? '#cbd5e1'}
              strokeWidth={p.strokeWidth ?? 2}
              strokeDasharray={p.strokeDasharray}
              strokeLinecap={p.strokeLinecap ?? 'round'}
              strokeLinejoin={p.strokeLinejoin ?? 'round'}
              opacity={p.opacity ?? 1}
            />
          ))}
        </g>

        {/* Architectural Hatching & Technical Details */}
        <g aria-hidden="true">
          {level.detailPaths.map((p, idx) => (
            <path
              key={`detail-${idx}`}
              d={p.d}
              fill={p.fill ?? 'none'}
              fillOpacity={p.fillOpacity ?? 1}
              stroke={p.stroke ?? '#64748b'}
              strokeWidth={p.strokeWidth ?? 1.4}
              strokeDasharray={p.strokeDasharray}
              strokeLinecap={p.strokeLinecap ?? 'round'}
              strokeLinejoin={p.strokeLinejoin ?? 'round'}
              opacity={p.opacity ?? 0.9}
            />
          ))}
        </g>

        {/* Dimension Witness Lines */}
        <g aria-hidden="true" className="font-mono-tech" fontSize="11" fill="#64748b">
          {level.dimensions.map((dim, idx) => {
            const isVertical = Math.abs(dim.x1 - dim.x2) < 2;
            const mx = (dim.x1 + dim.x2) / 2;
            const my = (dim.y1 + dim.y2) / 2;
            return (
              <g key={`dim-${idx}`}>
                <line
                  x1={dim.x1}
                  y1={dim.y1}
                  x2={dim.x2}
                  y2={dim.y2}
                  stroke="#334155"
                  strokeWidth="1.2"
                />
                {isVertical ? (
                  <>
                    <line x1={dim.x1 - 5} y1={dim.y1} x2={dim.x1 + 5} y2={dim.y1} stroke="#475569" strokeWidth="1.2" />
                    <line x1={dim.x2 - 5} y1={dim.y2} x2={dim.x2 + 5} y2={dim.y2} stroke="#475569" strokeWidth="1.2" />
                    <text
                      x={mx - 8}
                      y={my}
                      textAnchor="middle"
                      transform={`rotate(-90 ${mx - 8} ${my})`}
                    >
                      {dim.label}
                    </text>
                  </>
                ) : (
                  <>
                    <line x1={dim.x1} y1={dim.y1 - 5} x2={dim.x1} y2={dim.y1 + 5} stroke="#475569" strokeWidth="1.2" />
                    <line x1={dim.x2} y1={dim.y2 - 5} x2={dim.x2} y2={dim.y2 + 5} stroke="#475569" strokeWidth="1.2" />
                    <text x={mx} y={my - 6} textAnchor="middle">
                      {dim.label}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </g>

        {/* Static Architectural Notes */}
        <g aria-hidden="true" className="font-mono-tech" fontSize="11" fill="#64748b">
          {level.annotations.map((note, idx) => (
            <text key={`note-${idx}`} x={note.x} y={note.y} textAnchor={note.anchor ?? 'start'}>
              {note.text}
            </text>
          ))}
        </g>

        {/* Highlight Geometry Layer (renders glowing structural member on selection / hit / amber flash) */}
        <g aria-hidden="true">
          {level.hotspots.map((hotspot) => {
            const isStudySelected = mode === 'estudio' && selectedStudyId === hotspot.id;
            const isFound = mode === 'identificar' && foundIds.has(hotspot.id);
            const isCorrectFlash = lastCorrectId === hotspot.id;
            const isAmberFlash = flashTargetId === hotspot.id;
            const isWrong = wrongTapId === hotspot.id;

            const showTeal = isStudySelected || isCorrectFlash || isFound;
            if (!showTeal && !isAmberFlash && !isWrong) return null;

            const strokeColor = isAmberFlash
              ? '#f59e0b'
              : isWrong
                ? '#f87171'
                : '#2dd4bf';
            const fillColor = isAmberFlash
              ? '#f59e0b'
              : isWrong
                ? '#f87171'
                : '#2dd4bf';
            const fillAlpha = isFound && !isCorrectFlash && !isStudySelected ? 0.14 : 0.24;

            return (
              <g
                key={`hl-${hotspot.id}`}
                className={isAmberFlash ? 'animate-amber-flash' : undefined}
                filter={isAmberFlash ? 'url(#amber-glow)' : showTeal ? 'url(#teal-glow)' : undefined}
              >
                {hotspot.highlightFillPaths?.map((d, i) => (
                  <path key={`hf-${i}`} d={d} fill={fillColor} fillOpacity={fillAlpha} stroke="none" />
                ))}
                {hotspot.highlightPaths.map((d, i) => (
                  <path
                    key={`hs-${i}`}
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isAmberFlash || isStudySelected || isCorrectFlash ? 4.2 : 2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={isFound && !isCorrectFlash && !isStudySelected ? 0.72 : 1}
                  />
                ))}
              </g>
            );
          })}
        </g>

        {/* Interactive Hotspot Targets (Generous Thumb Hitboxes + Crisp Reticles) */}
        <g>
          {level.hotspots.map((hotspot) => {
            const { cx, cy, hitR } = getCoords(hotspot);
            const isStudySelected = mode === 'estudio' && selectedStudyId === hotspot.id;
            const isFound = mode === 'identificar' && foundIds.has(hotspot.id);
            const isCorrectFlash = lastCorrectId === hotspot.id;
            const isAmberFlash = flashTargetId === hotspot.id;
            const isWrong = wrongTapId === hotspot.id;
            const hasMissHistory = (missedCounts[hotspot.id] ?? 0) > 0 && mode === 'estudio';

            const nodeStroke = isAmberFlash
              ? '#f59e0b'
              : isWrong
                ? '#f87171'
                : isStudySelected || isCorrectFlash || isFound
                  ? '#2dd4bf'
                  : '#f59e0b';

            const nodeFill = isAmberFlash
              ? '#f59e0b'
              : isWrong
                ? '#7f1d1d'
                : isStudySelected || isCorrectFlash
                  ? '#2dd4bf'
                  : isFound
                    ? '#134e4a'
                    : '#0f172a';

            const labelTextColor =
              isAmberFlash || isStudySelected || isCorrectFlash
                ? '#0f172a'
                : isFound
                  ? '#5eead4'
                  : '#f8fafc';

            return (
              <g
                key={hotspot.id}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-label={
                  mode === 'estudio'
                    ? `${hotspot.variants.formal.term} (${hotspot.english})`
                    : `Punto ${hotspot.code}`
                }
                onClick={() => !disabled && onSelectHotspot(hotspot)}
                onKeyDown={(e) => handleKeyDown(e, hotspot)}
                className={`${disabled ? 'cursor-default' : 'cursor-pointer'} outline-none focus-visible:opacity-100 group`}
              >
                {/* Invisible generous hit region on structural element lines */}
                {hotspot.highlightPaths.map((d, i) => (
                  <path
                    key={`hit-path-${i}`}
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="36"
                    strokeLinecap="round"
                  />
                ))}

                {/* Generous invisible thumb-friendly circular touch target (>= 45px on 375px screen) */}
                <circle cx={cx} cy={cy} r={hitR} fill="transparent" />

                {/* Subtle outer reticle ring on hover / focus / active */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isAmberFlash || isStudySelected || isCorrectFlash ? 24 : 20}
                  fill="none"
                  stroke={nodeStroke}
                  strokeWidth={isAmberFlash || isStudySelected ? 2 : 1.2}
                  strokeDasharray={isAmberFlash || isStudySelected || isFound ? undefined : '4 3'}
                  opacity={
                    isAmberFlash || isStudySelected || isCorrectFlash
                      ? 0.9
                      : isFound
                        ? 0.6
                        : 0.48
                  }
                  className={
                    isAmberFlash
                      ? 'animate-amber-flash'
                      : isCorrectFlash
                        ? 'animate-teal-pop'
                        : 'transition-opacity duration-150 group-hover:opacity-100'
                  }
                />

                {/* Architectural crosshair ticks */}
                <g
                  stroke={nodeStroke}
                  strokeWidth="1.4"
                  opacity={isStudySelected || isAmberFlash ? 0.95 : 0.6}
                >
                  <line x1={cx - 25} y1={cy} x2={cx - 17} y2={cy} />
                  <line x1={cx + 17} y1={cy} x2={cx + 25} y2={cy} />
                  <line x1={cx} y1={cy - 25} x2={cx} y2={cy - 17} />
                  <line x1={cx} y1={cy + 17} x2={cx} y2={cy + 25} />
                </g>

                {/* Central Node Marker */}
                <circle
                  cx={cx}
                  cy={cy}
                  r="13.5"
                  fill={nodeFill}
                  stroke={nodeStroke}
                  strokeWidth="2.2"
                  className={isWrong ? 'animate-subtle-shake' : undefined}
                />

                {/* Inner Symbol: Checkmark if found in Identificar, Code in Estudio, Dot in active hunt */}
                {isFound && mode === 'identificar' ? (
                  <path
                    d={`M ${cx - 5} ${cy} L ${cx - 1.5} ${cy + 3.8} L ${cx + 5.5} ${cy - 4.2}`}
                    fill="none"
                    stroke={isCorrectFlash ? '#0f172a' : '#2dd4bf'}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : mode === 'estudio' ? (
                  <text
                    x={cx}
                    y={cy + 4}
                    textAnchor="middle"
                    className="font-mono-tech font-bold"
                    fontSize="10.5"
                    fill={labelTextColor}
                  >
                    {hotspot.code}
                  </text>
                ) : (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="3.8"
                    fill={
                      isAmberFlash || isCorrectFlash
                        ? '#0f172a'
                        : isWrong
                          ? '#fecaca'
                          : '#f59e0b'
                    }
                  />
                )}

                {/* Subtle missed-history indicator ring in Estudio mode */}
                {hasMissHistory && !isStudySelected && (
                  <circle
                    cx={cx + 12}
                    cy={cy - 12}
                    r="4"
                    fill="#f59e0b"
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Floating Score / Time Delta Callout directly at tapped point */}
        {feedback && feedbackCoords && (
          <g
            key={feedback.nonce}
            className="pointer-events-none animate-teal-pop"
            transform={`translate(${feedbackCoords.cx}, ${Math.max(48, feedbackCoords.cy - 34)})`}
          >
            <rect
              x="-38"
              y="-14"
              width="76"
              height="24"
              rx="4"
              fill={feedback.type === 'correct' ? '#0f172a' : '#451a03'}
              stroke={feedback.type === 'correct' ? '#2dd4bf' : '#f59e0b'}
              strokeWidth="1.6"
            />
            <text
              x="0"
              y="2"
              textAnchor="middle"
              className="font-mono-tech font-bold"
              fontSize="12"
              fill={feedback.type === 'correct' ? '#2dd4bf' : '#fbbf24'}
            >
              {feedback.type === 'correct'
                ? `+${feedback.pointsDelta ?? 100}`
                : feedback.timeDelta
                  ? `${feedback.timeDelta}s`
                  : 'ERROR'}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
