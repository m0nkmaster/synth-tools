# Per-Layer LFO Support

## Overview

Add independent LFO modulation to each synthesis layer, enabling more expressive and complex sound design. Each layer can have up to 2 LFOs that modulate layer-specific parameters.

## Current State

- **Global LFO only**: Single LFO at `config.lfo` (root level)
- **Global targets**: `pitch` (all oscillators), `filter` (global filter), `amplitude`, `pan`
- **No per-layer modulation**: All layers share the same global LFO

## Requirements

### Core Features

1. **2 LFOs per layer** (array of 0-2 LFO configurations)
2. **6 target parameters** (implemented iteratively):
   - Iteration 1: `gain`, `filter`, `pitch`
   - Iteration 2: `pan`, `fmIndex`, `filterQ`
3. **3 sync modes**: `free`, `retrigger`, `tempo`
4. **Keep global LFO** for master-level modulation (backwards compatible)
5. **5 waveforms**: sine, square, sawtooth, triangle, random

### Target Parameter Details

| Target | Description | Layer Types | Notes |
|--------|-------------|-------------|-------|
| `gain` | Layer amplitude (tremolo) | All | Modulates layer gain node |
| `filter` | Layer filter frequency | Layers with filter | Requires layer filter to exist |
| `pitch` | Layer pitch/detune | oscillator, fm | Modulates oscillator detune |
| `pan` | Layer stereo position | All | Requires adding per-layer pan |
| `fmIndex` | FM modulation index | fm only | Creates evolving timbres |
| `filterQ` | Layer filter resonance | Layers with filter | Modulates filter Q param |

### Sync Mode Details

| Mode | Behaviour | Use Case |
|------|-----------|----------|
| `free` | Each note creates its own LFO, no phase reset | Organic, varied modulation |
| `retrigger` | LFO phase resets to 0 on note-on | Consistent attack modulation |
| `tempo` | LFO frequency derived from BPM | Rhythmic, musical modulation |

### Tempo Sync

- BPM specified manually in `timing.bpm` (optional field)
- `tempoMultiplier` controls LFO rate relative to tempo:
  - `1` = 1 bar (4 beats at 4/4)
  - `0.5` = half bar
  - `0.25` = quarter note
  - `0.0625` = 1/16th note
  - `2`, `4`, etc. = multiple bars
- Actual LFO frequency = `(bpm / 60) / (4 * tempoMultiplier)` Hz

---

## Schema Changes

### New Enums

```typescript
export const layerLfoTargetEnum = z.enum([
  'gain',     // Layer amplitude
  'filter',   // Layer filter frequency
  'pitch',    // Layer pitch/detune
  'pan',      // Layer stereo position
  'fmIndex',  // FM modulation index
  'filterQ'   // Layer filter resonance
]);

export const lfoSyncModeEnum = z.enum(['free', 'retrigger', 'tempo']);
```

### New BOUNDS

```typescript
export const BOUNDS = {
  // ... existing bounds
  
  timing: {
    duration: { min: 0.1, max: 12 },
    bpm: { min: 20, max: 300 },  // For tempo-synced LFOs
  },
  
  layer: {
    pan: { min: -1, max: 1 },  // -1=left, 0=center, 1=right
  },
  
  layerLfo: {
    frequency: { min: 0.01, max: 20 },  // Hz (ignored if tempo sync)
    depth: { min: 0, max: 1 },
    delay: { min: 0, max: 10 },
    fade: { min: 0, max: 10 },
    tempoMultiplier: { min: 0.0625, max: 16 },  // 1/16 bar to 16 bars
  },
};
```

### Layer LFO Schema

```typescript
const layerLfoSchema = z.object({
  waveform: lfoWaveformEnum,  // sine, square, sawtooth, triangle, random
  frequency: z.number().min(0.01).max(20),  // Hz (used when sync != 'tempo')
  depth: z.number().min(0).max(1),
  target: layerLfoTargetEnum,
  delay: z.number().min(0).max(10).optional(),
  fade: z.number().min(0).max(10).optional(),
  sync: lfoSyncModeEnum.default('free'),
  tempoMultiplier: z.number().min(0.0625).max(16).optional(),  // For tempo sync
});
```

### Updated Layer Schema

```typescript
const layerSchema = z.object({
  type: layerTypeEnum,
  gain: z.number().min(0).max(1),
  pan: z.number().min(-1).max(1).optional(),  // NEW: per-layer pan
  envelope: envelopeSchema.optional(),
  filter: layerFilterSchema.optional(),
  saturation: saturationSchema.optional(),
  lfos: z.array(layerLfoSchema).max(2).optional(),  // NEW: 0-2 LFOs
  oscillator: oscillatorConfigSchema.optional(),
  noise: noiseConfigSchema.optional(),
  fm: fmConfigSchema.optional(),
  karplus: karplusConfigSchema.optional(),
});
```

### Updated Timing Schema

```typescript
const timingSchema = z.object({
  duration: z.number(),
  bpm: z.number().min(20).max(300).optional(),  // NEW: for tempo sync
});
```

### New Derived Type

```typescript
export type LayerLFOConfig = z.infer<typeof layerLfoSchema>;
```

---

## Audio Implementation

### New Function: `createLayerLFO()`

Location: `src/audio/synthCore.ts`

```typescript
interface LayerLFOParams {
  ctx: AudioContext | OfflineAudioContext;
  lfo: LayerLFOConfig;
  layerGainNode: GainNode;
  layerFilterNode?: BiquadFilterNode;
  oscillatorSources: AudioScheduledSourceNode[];
  fmModulationGain?: GainNode;  // For fmIndex target
  layerPanner?: StereoPannerNode;  // For pan target
  startTime: number;
  bpm?: number;  // For tempo sync
}

interface LayerLFOResult {
  sources: AudioScheduledSourceNode[];
  // For pan target: output node that replaces layer output
  outputNode?: AudioNode;
}

function createLayerLFO(params: LayerLFOParams): LayerLFOResult;
```

### Target Routing

| Target | Audio Node | Parameter | Scaling |
|--------|-----------|-----------|---------|
| `gain` | layerGainNode | gain | depth * currentGain |
| `filter` | layerFilterNode | frequency | depth * baseFreq |
| `pitch` | oscillatorSources | detune | depth * 100 cents |
| `pan` | layerPanner | pan | depth * 1.0 |
| `fmIndex` | fmModulationGain | gain | depth * currentGain |
| `filterQ` | layerFilterNode | Q | depth * baseQ |

### Sync Implementation

**Free mode:**
- LFO oscillator starts at `startTime`
- Each note creates independent LFO instance

**Retrigger mode:**
- Same as free (phase 0 at startTime is natural behaviour)
- Explicitly documented as "reset on note-on"

**Tempo mode:**
- Calculate LFO frequency from BPM and tempoMultiplier
- `lfoFreq = (bpm / 60) / (4 * tempoMultiplier)`
- Example: 120 BPM, multiplier 1 (1 bar) = 0.5 Hz

---

## Integration Points

### Static Synthesizer (`synthesizer.ts`)

1. After creating layer sources, check for `layer.lfos`
2. For each LFO, call `createLayerLFO()` with:
   - Layer gain node
   - Layer filter node (if exists)
   - Oscillator sources (for pitch target)
   - FM modulation gain (for fmIndex target)
   - Layer panner (created if pan target or layer.pan set)
3. Track LFO sources for cleanup
4. Pass `config.timing.bpm` for tempo sync

### Realtime Synthesizer (`realtimeSynth.ts`)

1. Mirror static synth changes in `createVoice()`
2. Add LFO sources to `ActiveVoice.lfoSources`
3. Stop LFO sources on noteOff
4. Handle BPM from config

### Per-Layer Pan

When `layer.pan` is defined OR an LFO targets `pan`:
1. Create `StereoPannerNode` for layer
2. Insert into layer signal chain after saturation
3. Set initial pan value from `layer.pan` (default 0)
4. LFO modulates `panner.pan` AudioParam

---

## UI Requirements

### Layer Panel Updates

Each layer's collapsible panel gets a new "LFOs" section:

```
▼ Layer 1: Oscillator
  ├── [existing: gain, envelope, filter, etc.]
  └── ▼ LFOs (2)
      ├── LFO 1
      │   ├── Waveform: [sine ▼]
      │   ├── Target: [gain ▼]
      │   ├── Rate: [slider 0.01-20 Hz] or [tempo dropdown if sync=tempo]
      │   ├── Depth: [slider 0-1]
      │   ├── Sync: [free | retrigger | tempo]
      │   ├── Delay: [slider 0-10s]
      │   └── Fade: [slider 0-10s]
      ├── LFO 2 (similar)
      └── [+ Add LFO] (if < 2)
```

### Conditional UI

- `tempoMultiplier` dropdown only shown when `sync = 'tempo'`
- `fmIndex` target only enabled for FM layers
- `filter`/`filterQ` targets only enabled if layer has filter
- BPM input in timing section (used by all tempo-synced LFOs)

### Visual Feedback

- Waveform preview icon next to each LFO
- Badge showing LFO count when section collapsed

---

## AI Prompt Updates

### Schema Prompt Additions

Add to layer schema in `generateSchemaPrompt()`:

```
"lfos": [{ 
  "waveform": "sine"|"square"|"sawtooth"|"triangle"|"random",
  "frequency": number (0.01-20 Hz, ignored if tempo sync),
  "depth": number (0-1),
  "target": "gain"|"filter"|"pitch"|"pan"|"fmIndex"|"filterQ",
  "delay": number (0-10s, optional),
  "fade": number (0-10s, optional),
  "sync": "free"|"retrigger"|"tempo" (default: "free"),
  "tempoMultiplier": number (0.0625-16, for tempo sync)
}] (optional, max 2 LFOs per layer)
```

### Parameter Guide Additions

Add to `generateParameterGuide()`:

```
PER-LAYER LFOs:
- Each layer supports 0-2 independent LFOs
- Targets: gain (tremolo), filter (wah), pitch (vibrato), pan, fmIndex, filterQ
- Sync modes: free (independent), retrigger (reset on note), tempo (BPM-locked)
- For tempo sync, set timing.bpm and use tempoMultiplier (1=bar, 0.25=beat)
- Typical settings: vibrato=pitch/2-6Hz/0.03-0.05, tremolo=gain/4-8Hz/0.3-0.5
```

---

## Implementation Phases

### Phase 1: Core Schema & Audio (Iteration 1 targets)

1. Add enums, BOUNDS, schemas to `soundConfig.ts`
2. Add derived types
3. Create `createLayerLFO()` in `synthCore.ts` for `gain`, `filter`, `pitch`
4. Integrate into `synthesizer.ts`
5. Integrate into `realtimeSynth.ts`
6. Update AI prompts

### Phase 2: Additional Targets (Iteration 2)

1. Add per-layer pan support
2. Implement `pan` target
3. Implement `fmIndex` target (requires exposing FM modulation gain)
4. Implement `filterQ` target

### Phase 3: UI

1. Create `LayerLFOEditor` component
2. Add collapsible LFO section to layer panels
3. Add BPM control to timing section
4. Add conditional target filtering

### Phase 4: Polish

1. Add unit tests for layer LFO creation
2. Add schema validation tests
3. Update example presets with layer LFOs
4. Update documentation

---

## Backwards Compatibility

- Existing configs without `lfos` array work unchanged
- Existing configs without `layer.pan` work unchanged
- Existing configs without `timing.bpm` work unchanged
- Global LFO continues to work as before

---

## Validation Rules

1. `lfos` array max length: 2
2. `fmIndex` target only valid for layers with `type: 'fm'`
3. `filter`/`filterQ` targets only valid for layers with `filter` defined
4. `tempoMultiplier` only meaningful when `sync: 'tempo'`
5. If `sync: 'tempo'` but no `timing.bpm`, fall back to 120 BPM default

---

## Success Criteria

1. Layer LFOs produce audible modulation in static synthesis
2. Layer LFOs produce audible modulation in real-time MIDI playback
3. All 3 sync modes work correctly
4. Tempo sync accurately follows BPM
5. UI allows adding/editing/removing layer LFOs
6. AI can generate configs with layer LFOs
7. No breaking changes to existing configs
