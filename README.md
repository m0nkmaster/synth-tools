# Synth Tools

Browser-based synthesizer and sample pack toolkit. Create sounds with AI, build drum kits, and export to OP-Z. Audio stays in the browser; optional AI text requests use a server proxy.

## Features

### 🎹 Synthesizer
Full-featured Web Audio synth with AI-powered sound design.
- **Layered synthesis**: Oscillators, noise, FM, Karplus-Strong
- **Per-layer processing**: Filters, saturation, envelopes
- **Modulation**: LFO targeting pitch, filter, amplitude, pan
- **Effects chain**: Reverb, delay, distortion, compressor, gate
- **AI generation**: Describe any sound, get a playable patch (OpenAI/Gemini/Anthropic)
- **MIDI input**: Play live with any connected controller
- **JSON editor**: Full control over synthesis parameters
- **Export**: Download as WAV

### 🤖 AI Kit Generator
Generate complete 24-sound drum kits from text prompts.
- Describe your kit style ("vintage 808", "industrial", "lo-fi jazz")
- AI plans and synthesizes all 24 sounds
- Exports as ready-to-use OP-Z drum pack
- Supports OpenAI, Google Gemini, and Anthropic

### 🥁 Drum Kit Creator
Build OP-Z drum packs from your own samples.
- Import up to 24 audio files (WAV, AIFF, MP3, M4A, FLAC)
- Auto-converts to OP-Z format (mono, 16-bit, 44.1kHz)
- Automatic classification (kick, snare, hat, cymbal)
- Pitch detection for melodic samples
- Per-slice volume, pitch, and preview controls
- Waveform visualization

### 🔬 Sample Analyzer
Inspect existing OP-Z drum packs.
- Parse and display metadata
- Visualize waveform with slice boundaries
- Audition individual slices
- View all parameters (volume, pitch, playmode, reverse)

### 💾 USB Browser
Direct OP-Z file management (Chromium browsers only).
- Browse sample pack slots
- Upload packs directly to device
- Delete and replace existing packs

## Quick Start

Use Bun 1.4.4 or newer (CI pins 1.4.4).

```bash
bun install --frozen-lockfile
bun dev
```

Open http://localhost:5173

## AI Setup

For AI-powered features, put provider keys in a local `.env` file:

```dotenv
OPENAI_API_KEY=...
GEMINI_API_KEY=...
ANTHROPIC_API_KEY=...
```

Only the selected provider needs a key. Optional `OPENAI_MODEL`, `GEMINI_MODEL`, and `ANTHROPIC_MODEL` override the server defaults. Never prefix secrets with `VITE_`: Vite exposes those values to browsers.

Run `bun run dev:server` alongside `bun dev`. Vite proxies `/api` to the local server on port 3001. The server binds to `127.0.0.1` by default; `HOST` and `PORT` override it. Production uses the shared handler through AWS Lambda.

The production AI endpoint is public and uses the operator's provider keys. Request validation and size limits do not provide authentication or a spending limit; protect access and provider budgets before offering it beyond trusted users.

## OP-Z Installation

After exporting a drum pack:

1. Connect OP-Z in content mode
2. Copy `.aif` file to `sample packs/<track>/<slot>/`
   - Tracks: `1-kick`, `2-snare`, `3-perc`, `4-fx`
   - Slots: `01` through `10`
3. Eject and reboot OP-Z

## Commands

```bash
bun install       # Install dependencies
bun dev           # Dev server (localhost:5173)
bun run build     # Production build
bun test          # Run tests
bun run typecheck # Check frontend, server, and Lambda types
bun run lint      # Check linting
bun run lint:fix  # Auto-fix lint issues
```

## Tech Stack

| Component | Technology |
|-----------|------------|
| Runtime | Bun |
| UI | Vite + React + TypeScript + MUI |
| Audio | Web Audio API + ffmpeg.wasm |
| AI | OpenAI / Google Gemini / Anthropic |
| Testing | Bun test runner; Vitest assertions/UI |

## Documentation

- **[User Guide](user-guide/user-guide.md)** — How to use each feature
- **[Developer Docs](developer-docs/README.md)** — Architecture and internals

## Privacy

- All audio processing runs locally in your browser
- No files uploaded except AI text prompts (when using AI features)
- Network is needed for AI and first-load external assets such as FFmpeg; offline startup is not guaranteed

## Related Tools

- **[TE Drum Utility](https://teenage.engineering/apps/drum-utility)** — Official Teenage Engineering drum pack tool
- **[teoperator](https://github.com/schollz/teoperator)** — CLI tool by [@schollz](https://github.com/schollz) for OP-1/OP-Z patches

## License

MIT

## Credits

- **Format specification** from [schollz/teoperator](https://github.com/schollz/teoperator)
- **Compatibility testing** against [TE Drum Utility](https://teenage.engineering/apps/drum-utility)
- Built with ❤️ for the Teenage Engineering community
