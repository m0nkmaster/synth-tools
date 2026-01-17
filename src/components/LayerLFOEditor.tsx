/**
 * LayerLFOEditor - Component for editing individual layer LFOs
 * Follows Teenage Engineering design patterns from SynthesizerUI
 */

import React from 'react';
import { BOUNDS, lfoWaveformEnum, layerLfoTargetEnum, lfoSyncModeEnum } from '../types/soundConfig';
import type { LayerLFOConfig, Layer } from '../types/soundConfig';
import type { z } from 'zod';

type LfoWaveform = z.infer<typeof lfoWaveformEnum>;
type LayerLfoTarget = z.infer<typeof layerLfoTargetEnum>;
type LfoSyncMode = z.infer<typeof lfoSyncModeEnum>;

interface LayerLFOEditorProps {
  lfo: LayerLFOConfig;
  layer: Layer;
  onUpdate: (lfo: LayerLFOConfig) => void;
  onRemove: () => void;
  isMobile?: boolean;
  knobSize?: 'small' | 'medium' | 'large';
  btnSize?: 'small' | 'medium' | 'large';
  TE: {
    orange: string;
    yellow: string;
    cyan: string;
    green: string;
    pink: string;
    black: string;
    dark: string;
    grey: string;
    light: string;
    border: string;
    panel: string;
    surface: string;
  };
}

// MiniKnob component (copied from SynthesizerUI pattern)
interface MiniKnobProps {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  color?: string;
  logarithmic?: boolean;
  disabled?: boolean;
  size?: 'small' | 'medium' | 'large';
  TE: LayerLFOEditorProps['TE'];
}

function MiniKnob({ value, min, max, onChange, label, color, logarithmic, disabled, size = 'small', TE }: MiniKnobProps) {
  const knobColor = color || TE.orange;
  const [dragging, setDragging] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [inputValue, setInputValue] = React.useState('');
  const dragStart = React.useRef({ y: 0, value: 0 });
  const hasDragged = React.useRef(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const normalized = logarithmic
    ? Math.log(Math.max(min, value) / min) / Math.log(max / min)
    : (value - min) / (max - min);
  const rotation = normalized * 270 - 135;

  const sizes = {
    small: { knob: 24, indicator: 3, indicatorTop: 3, origin: 9, labelSize: 6, valueSize: 9 },
    medium: { knob: 32, indicator: 4, indicatorTop: 4, origin: 12, labelSize: 7, valueSize: 11 },
    large: { knob: 44, indicator: 5, indicatorTop: 6, origin: 16, labelSize: 9, valueSize: 16 },
  };
  const s = sizes[size];

  const handleStart = (clientY: number) => {
    if (disabled || editing) return;
    setDragging(true);
    hasDragged.current = false;
    dragStart.current = { y: clientY, value };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    handleStart(e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    e.preventDefault();
    handleStart(e.touches[0].clientY);
  };

  const handleInputSubmit = () => {
    const num = parseFloat(inputValue);
    if (!isNaN(num)) {
      onChange(Math.max(min, Math.min(max, num)));
    }
    setEditing(false);
  };

  React.useEffect(() => {
    if (!dragging) return;

    const moveHandler = (clientY: number) => {
      if (!dragging) return;
      const delta = dragStart.current.y - clientY;
      const sensitivity = logarithmic ? 0.01 : (max - min) / 200;
      const change = delta * sensitivity;
      const newValue = logarithmic
        ? dragStart.current.value * Math.pow(max / min, change)
        : dragStart.current.value + change;
      const clamped = Math.max(min, Math.min(max, newValue));
      onChange(clamped);
      hasDragged.current = true;
    };

    const mouseMoveHandler = (e: MouseEvent) => moveHandler(e.clientY);
    const touchMoveHandler = (e: TouchEvent) => {
      e.preventDefault();
      moveHandler(e.touches[0].clientY);
    };

    const up = () => {
      setDragging(false);
    };

    window.addEventListener('mousemove', mouseMoveHandler);
    window.addEventListener('mouseup', up);
    window.addEventListener('touchmove', touchMoveHandler, { passive: false });
    window.addEventListener('touchend', up);

    return () => {
      window.removeEventListener('mousemove', mouseMoveHandler);
      window.removeEventListener('mouseup', up);
      window.removeEventListener('touchmove', touchMoveHandler);
      window.removeEventListener('touchend', up);
    };
  }, [dragging, min, max, onChange, logarithmic, value]);

  const display = value >= 1000 ? `${(value/1000).toFixed(1)}k` : value >= 100 ? value.toFixed(0) : value >= 1 ? value.toFixed(1) : value.toFixed(2);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, userSelect: 'none', opacity: disabled ? 0.4 : 1, touchAction: 'none' }}>
      <div
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        style={{
          width: s.knob, height: s.knob, borderRadius: '50%',
          background: TE.surface, border: `2px solid ${TE.border}`,
          position: 'relative', cursor: disabled ? 'default' : dragging ? 'grabbing' : 'grab',
          boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.3)',
        }}
      >
        <div style={{
          position: 'absolute', width: s.indicator, height: s.indicator, background: knobColor, borderRadius: '50%',
          top: s.indicatorTop, left: '50%', transformOrigin: `0 ${s.origin}px`, transform: `translateX(-50%) rotate(${rotation}deg)`,
          boxShadow: `0 0 4px ${knobColor}60`,
        }} />
      </div>
      <span style={{ fontSize: s.labelSize, color: TE.grey, fontWeight: 700, letterSpacing: 0.3 }}>{label}</span>
      {editing ? (
        <input
          ref={inputRef}
          type="number"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onBlur={handleInputSubmit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleInputSubmit();
            else if (e.key === 'Escape') setEditing(false);
          }}
          style={{
            width: s.knob + 16,
            fontSize: s.valueSize,
            fontWeight: 700,
            textAlign: 'center',
            border: `1px solid ${knobColor}`,
            borderRadius: 3,
            padding: '1px 2px',
            outline: 'none',
            background: TE.surface,
            color: TE.black,
          }}
          step="any"
        />
      ) : (
        <span
          style={{ fontSize: s.valueSize, color: TE.black, fontWeight: 700, cursor: 'pointer' }}
          onClick={() => {
            setEditing(true);
            setInputValue(value.toString());
          }}
        >
          {display}
        </span>
      )}
    </div>
  );
}

// Btn component (copied from SynthesizerUI pattern)
function Btn({
  active,
  onClick,
  children,
  color,
  small,
  size = 'small',
  ariaLabel,
  title,
  TE,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  color: string;
  small?: boolean;
  size?: 'small' | 'medium' | 'large';
  ariaLabel?: string;
  title?: string;
  TE: LayerLFOEditorProps['TE'];
}) {
  const sizes = {
    small: { fontSize: small ? 7 : 8, padding: small ? '2px 4px' : '3px 6px', minWidth: 20 },
    medium: { fontSize: 9, padding: '4px 6px', minWidth: 28 },
    large: { fontSize: 11, padding: '6px 8px', minWidth: 36 },
  };
  const s = sizes[size];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={ariaLabel}
      title={title}
      style={{
        fontSize: s.fontSize,
        fontWeight: 700,
        padding: s.padding,
        minWidth: s.minWidth,
        border: `1px solid ${active ? color : TE.border}`,
        borderRadius: 2,
        background: active ? `${color}20` : TE.panel,
        color: active ? color : TE.grey,
        cursor: 'pointer',
        touchAction: 'manipulation',
      }}
    >
      {children}
    </button>
  );
}

export function LayerLFOEditor({ lfo, layer, onUpdate, onRemove, isMobile = false, knobSize = 'small', btnSize = 'small', TE }: LayerLFOEditorProps) {
  const updateLfo = (patch: Partial<LayerLFOConfig>) => {
    const updated = { ...lfo, ...patch };
    // Clear tempoMultiplier if sync is not tempo
    if (updated.sync !== 'tempo' && updated.tempoMultiplier !== undefined) {
      updated.tempoMultiplier = undefined;
    }
    onUpdate(updated);
  };

  // Filter target options based on layer type
  // All standard targets available for all layers, fmIndex only for FM layers
  const availableTargets: LayerLfoTarget[] = ['gain', 'filter', 'pitch', 'pan', 'filterQ'];
  
  // fmIndex only for FM layers
  if (layer.type === 'fm') {
    availableTargets.push('fmIndex');
  }

  const waveformIcons: Record<LfoWaveform, string> = {
    sine: '∿',
    square: '⊓',
    sawtooth: '⋰',
    triangle: '△',
    random: '◊',
  };
  const waveformOrder: LfoWaveform[] = ['sine', 'square', 'sawtooth', 'triangle', 'random'];

  // Tempo multiplier options (musical note values)
  const tempoMultiplierOptions = [
    { value: 0.0625, label: '1/16' },
    { value: 0.125, label: '1/8' },
    { value: 0.25, label: '1/4' },
    { value: 0.5, label: '1/2' },
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 4, label: '4' },
    { value: 8, label: '8' },
    { value: 16, label: '16' },
  ];

  return (
    <div style={{
      background: TE.panel,
      border: `1px solid ${TE.border}`,
      borderRadius: 4,
      padding: isMobile ? '10px 12px' : '6px 8px',
      marginBottom: isMobile ? 10 : 6,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: isMobile ? 10 : 6 }}>
        <span style={{ fontSize: isMobile ? 9 : 7, fontWeight: 800, color: TE.orange, letterSpacing: 0.5 }}>LFO</span>
        <button
          onClick={onRemove}
          style={{
            width: isMobile ? 24 : 18,
            height: isMobile ? 24 : 18,
            border: 'none',
            background: `${TE.pink}20`,
            borderRadius: 2,
            fontSize: isMobile ? 14 : 10,
            color: TE.pink,
            cursor: 'pointer',
            fontWeight: 700,
            touchAction: 'manipulation',
          }}
        >
          ×
        </button>
      </div>

      <div style={{ display: 'flex', gap: isMobile ? 10 : 6, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        {/* Waveform selection */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 6 : 4 }}>
          <span style={{ fontSize: isMobile ? 8 : 6, color: TE.grey, fontWeight: 700, letterSpacing: 0.3 }}>WAVE</span>
          <div style={{ display: 'flex', gap: isMobile ? 6 : 2, flexWrap: 'wrap' }}>
            {waveformOrder.map(wf => (
              <Btn
                key={wf}
                active={lfo.waveform === wf}
                onClick={() => updateLfo({ waveform: wf as LfoWaveform })}
                color={TE.orange}
                small
                size={btnSize}
                ariaLabel={`${wf} waveform`}
                title={wf}
                TE={TE}
              >
                {waveformIcons[wf]}
              </Btn>
            ))}
          </div>
        </div>

        {/* Target dropdown */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 6 : 4 }}>
          <span style={{ fontSize: isMobile ? 8 : 6, color: TE.grey, fontWeight: 700, letterSpacing: 0.3 }}>TARGET</span>
          <select
            value={lfo.target}
            onChange={(e) => updateLfo({ target: e.target.value as LayerLfoTarget })}
            style={{
              background: TE.panel,
              border: `1px solid ${TE.border}`,
              borderRadius: 3,
              color: TE.black,
              fontSize: isMobile ? 11 : 9,
              padding: '4px 6px',
              cursor: 'pointer',
              minWidth: isMobile ? 100 : 80,
            }}
          >
            {availableTargets.map(target => (
              <option key={target} value={target}>
                {target.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        {/* Sync mode dropdown */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 6 : 4 }}>
          <span style={{ fontSize: isMobile ? 8 : 6, color: TE.grey, fontWeight: 700, letterSpacing: 0.3 }}>SYNC</span>
          <select
            value={lfo.sync}
            onChange={(e) => updateLfo({ sync: e.target.value as LfoSyncMode })}
            style={{
              background: TE.panel,
              border: `1px solid ${TE.border}`,
              borderRadius: 3,
              color: TE.black,
              fontSize: isMobile ? 11 : 9,
              padding: '4px 6px',
              cursor: 'pointer',
              minWidth: isMobile ? 100 : 80,
            }}
          >
            <option value="free">FREE</option>
            <option value="retrigger">RETRIG</option>
            <option value="tempo">TEMPO</option>
          </select>
        </div>

        {/* Frequency (when sync != tempo) or Tempo Multiplier (when sync = tempo) */}
        {lfo.sync === 'tempo' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 6 : 4 }}>
            <span style={{ fontSize: isMobile ? 8 : 6, color: TE.grey, fontWeight: 700, letterSpacing: 0.3 }}>TEMPO</span>
            <select
              value={lfo.tempoMultiplier ?? 1}
              onChange={(e) => updateLfo({ tempoMultiplier: parseFloat(e.target.value) })}
              style={{
                background: TE.panel,
                border: `1px solid ${TE.border}`,
                borderRadius: 3,
                color: TE.black,
                fontSize: isMobile ? 11 : 9,
                padding: '4px 6px',
                cursor: 'pointer',
                minWidth: isMobile ? 80 : 60,
              }}
            >
              {tempoMultiplierOptions.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <MiniKnob
            value={lfo.frequency}
            min={BOUNDS.layerLfo.frequency.min}
            max={BOUNDS.layerLfo.frequency.max}
            onChange={(v) => updateLfo({ frequency: v })}
            label="FREQ"
            color={TE.orange}
            logarithmic
            size={knobSize}
            TE={TE}
          />
        )}

        {/* Depth */}
        <MiniKnob
          value={lfo.depth}
          min={BOUNDS.layerLfo.depth.min}
          max={BOUNDS.layerLfo.depth.max}
          onChange={(v) => updateLfo({ depth: v })}
          label="DEPTH"
          color={TE.orange}
          size={knobSize}
          TE={TE}
        />

        {/* Delay */}
        <MiniKnob
          value={lfo.delay ?? 0}
          min={BOUNDS.layerLfo.delay.min}
          max={BOUNDS.layerLfo.delay.max}
          onChange={(v) => updateLfo({ delay: v })}
          label="DELAY"
          color={TE.orange}
          size={knobSize}
          TE={TE}
        />

        {/* Fade */}
        <MiniKnob
          value={lfo.fade ?? 0}
          min={BOUNDS.layerLfo.fade.min}
          max={BOUNDS.layerLfo.fade.max}
          onChange={(v) => updateLfo({ fade: v })}
          label="FADE"
          color={TE.orange}
          size={knobSize}
          TE={TE}
        />
      </div>
    </div>
  );
}
