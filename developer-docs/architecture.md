# Architecture

Synth Tools is a React/Vite browser application. Web Audio and ffmpeg.wasm process audio locally. `src/services/ai.ts` sends text requests to `/api/ai/generate`; `server/ai-handler.ts` calls OpenAI, Gemini, or Anthropic with server-only credentials. `server/index.ts` serves local development and `lambda/index.ts` adapts the same handler to AWS.

## Main paths

- `src/types/soundConfig.ts`: Zod schemas, parameter bounds, defaults, and AI prompt descriptions. Configurations support 1–8 layers. Imported JSON and bundled presets use parsed schema output, including defaults and transformations.
- `src/audio/synthCore.ts`: layer sources, filters, modulation, and shared effects. `synthesizer.ts` renders one-shots offline; `realtimeSynth.ts` manages up to 16 held MIDI voices. Effects run EQ → distortion → compressor → chorus → delay → reverb. The offline renderer adds a timed gate afterward; live MIDI does not apply that gate.
- `src/hooks/useSlices.ts`: sequential sample imports, with duration, classification, and pitch analysis in parallel for each file. AIFF is converted once for analysis and playback. Failed decodes remain error slices.
- `src/audio/ffmpeg.ts`: one shared worker, with whole jobs serialized through `withFFmpeg`. Jobs check command exit codes and remove temporary files in `finally`. `convert.ts` provides reusable WAV conversion.
- `src/audio/pack.ts`: checks slice count/status, transcodes, validates actual frame counts against the requested limit and 11.8-second ceiling, calculates contiguous exclusive boundaries, and injects metadata.
- `src/audio/aiff.ts`: bounds-checked AIFF/AIFC chunks and extended-precision sample rates. Replaces existing `op-1` APPL metadata without duplicating it.
- `src/utils/presets.ts`: localStorage persistence. Storage failures surface as typed errors; reads and deletion remain available when writes exceed quota.

## Pages

| Route | Purpose |
|---|---|
| `/synthesizer` | Sound design, presets, MIDI, step sequencer, AI, WAV export |
| `/drum-creator` | Import samples and export OP-Z packs |
| `/sample-analyzer` | Inspect metadata and audition exclusive slice boundaries |
| `/ai-kit-generator` | Plan 24 sounds, generate configs in chunks, render locally, build a pack |
| `/usb-browser` | Select an OP-Z directory and manage slots through the File System Access API |
| `/visual-node-synth` | Experimental visual editor; its graph does not render audio |

## AI and persistence boundaries

The server validates providers, text lengths, and request shape. The client validates kit plans and exact batch lengths before assigning names to configs. Failed chunks retain their positions. Cancelled UI runs cannot overwrite later runs; already submitted provider requests may still complete and incur charges.

Audio files are not sent to AI providers. Credentials stay on the server. The public Lambda URL has no user authentication or distributed rate limit; deployment operators must restrict access and provider spending separately.

## Build and deployment

Bun's committed lockfiles pin dependencies. CI checks lint, tests, all TypeScript projects, and both builds. A push to `main` also runs the AWS deployment workflow. Terraform is maintained in `infra/`; pushing source does not apply Terraform changes.

Historical design notes and fixture packs are in `wip-docs/`; current implementation documentation is in `developer-docs/` and `docs/features/`.
