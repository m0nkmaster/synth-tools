# PRD: Per-Layer LFO Modulation

**Status:** Implemented  
**Feature Owner:** —  
**Version:** 1.0

## Problem Statement

The synthesiser's global LFO applies uniform modulation across all layers, limiting sound design possibilities. Users need independent modulation per oscillator/layer to create richer, more expressive timbres—essential for evolving pads, complex leads, and dynamic textures.

## Solution

Add up to 2 independent LFOs per synthesis layer with 6 modulation targets and 3 sync modes.

### Modulation Targets

- **Gain** — Tremolo/amplitude modulation
- **Filter** — Wah-style filter sweeps  
- **Pitch** — Vibrato effects
- **Pan** — Stereo movement
- **FM Index** — Evolving FM timbres (FM layers only)
- **Filter Q** — Resonance modulation

### Sync Modes

| Mode | Behaviour |
|------|-----------|
| Free | Continuous, independent per note |
| Retrigger | Resets phase on note-on |
| Tempo | BPM-synced for rhythmic modulation |

## User Interface

The LFO editor follows the existing Teenage Engineering-inspired design language:

- **Compact inline controls** — Knobs for frequency, depth, delay, and fade
- **Waveform selector** — Icon buttons (∿ ⊓ ⋰ △ ◊) for quick waveform switching
- **Target dropdown** — Context-aware options based on layer type
- **Sync mode toggle** — Switches between free, retrigger, and tempo modes
- **Tempo multiplier** — Musical note value selector (1/16 to 16 bars) when tempo-synced
- **Add/remove controls** — Up to 2 LFOs per layer with clear remove buttons

Each layer panel includes a collapsible LFO section with badge count when collapsed.

## Success Metrics

- All targets produce audible modulation in both offline and real-time synthesis
- Tempo sync accurately follows project BPM
- No breaking changes to existing presets

## Out of Scope

- Per-LFO output visualisation
- LFO-to-LFO modulation chains
- MIDI CC mapping for LFO parameters
