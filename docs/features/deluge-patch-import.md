# Deluge Patch Import

## Goal

Import Synthstrom Deluge `.XML` synth patches and convert them into the app's existing `SoundConfig` format for approximate playback and editing.

This first phase does not replace the app's internal synth config and does not export Deluge XML.

## MVP Scope

- Parse Deluge synth patch XML files.
- Support both XML styles used by Deluge patches:
  - Attribute style: `<osc1 type="saw" transpose="0" />`
  - Child element style: `<osc1><type>square</type></osc1>`
- Convert subtractive patches with oscillators, envelopes, lowpass filter, unison, and basic effects.
- Convert simple FM patches into playable approximations.
- Show warnings for unsupported or approximated Deluge features.
- Add a `.XML` import control to `SynthesizerUI`.

## Implementation Plan

1. Add `src/audio/delugePatch.ts`.
2. Parse XML with browser `DOMParser`; avoid new dependencies.
3. Add helpers for reading values from either attributes or child elements.
4. Decode Deluge fixed-point hex params from `defaultParams`.
5. Normalize parsed data into a typed `DelugePatch` object.
6. Add `src/audio/delugeAdapter.ts`.
7. Convert `DelugePatch` into `{ config: SoundConfig, warnings: string[] }`.
8. Add UI import in `src/pages/SynthesizerUI.tsx`.
9. Display import warnings near the JSON/validation area.
10. Add parser and adapter tests.

## Initial Mapping

| Deluge | App `SoundConfig` |
| --- | --- |
| `osc1`, `osc2` | Oscillator layers |
| `type="sine"` | `waveform: "sine"` |
| `type="square"` | `waveform: "square"` |
| `type="saw"` | `waveform: "sawtooth"` |
| `type="triangle"` | `waveform: "triangle"` |
| `transpose`, `cents` | Oscillator detune |
| `oscAVolume`, `oscBVolume` | Layer gain |
| `noiseVolume` | Noise layer gain |
| `envelope1` | Global amplitude envelope |
| `envelope2` | Filter or FM envelope where useful |
| `lpfFrequency`, `lpfResonance` | Global lowpass filter |
| `unison` | Oscillator unison |
| `lfo1` | Single app LFO when target can be inferred |
| `reverbAmount` | Reverb mix approximation |
| `delayRate`, `delayFeedback` | Delay approximation |
| `modFXType="StereoChorus"` | Chorus approximation |
| `mode="fm"` | Basic FM layer approximation |

## Test Fixtures

Use representative patches from `/Users/robmacdonald/Deluge/Synths_backup`:

- `Robs/Rob Bass.XML`
- `Robs/Rob Atmos.XML`
- `Factory/068 FM Bells 1.XML`
- `Rephazer/Blooming Field/R800 Blooming Field Piano.XML`
- `Rephazer/Blooming Field/R830 FM Gated Pad.XML`

## Tests

- Parse attribute-style XML.
- Parse child-element-style XML.
- Decode fixed-point hex params.
- Convert subtractive patch to valid `SoundConfig`.
- Convert basic FM patch to valid `SoundConfig`.
- Warn on sample-backed patches without crashing.
- Smoke-test imported configs with `synthesizeSound(config)`.

## Unsupported In MVP

- Sample oscillators and multisample ranges.
- Wavetables.
- Exact Deluge filter models and slopes.
- Full patch cable modulation matrix.
- MPE-specific controls.
- Arpeggiator behavior.
- Stutter behavior.
- Sidechain behavior.
- Round-trip export back to Deluge XML.

## Acceptance Criteria

- Importing `Robs/Rob Bass.XML` creates a playable bass patch.
- Importing `Robs/Rob Atmos.XML` creates a playable pad/atmos patch.
- Importing `Factory/068 FM Bells 1.XML` creates a playable FM approximation.
- Importing sample-based patches returns clear warnings instead of crashing.
- Imported configs pass `soundConfigSchema` validation.
- `bun test` passes.
