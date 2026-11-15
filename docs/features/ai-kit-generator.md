# AI Kit Generator

The generator plans exactly 24 sounds from a description, requests synthesis configs, renders audio locally, and builds an OP-Z pack. Supported providers are OpenAI, Gemini, and Anthropic through the server proxy. Configure `OPENAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY` on the server; never expose keys through Vite variables.

## Pipeline

1. Validate a plan with a kit name and 24 named sounds in kick/snare/hihat/tom/perc/fx categories.
2. Generate configs in parallel chunks of four by default (`VITE_AI_BATCH_CHUNK_SIZE`). A full successful kit uses one planning request and six config requests. Each batch must return exactly its requested count; invalid batches retain empty positions and report errors.
3. Apply short percussion envelopes and category duration limits, remove reverb/delay, and render each successful sound with Web Audio.
4. Downmix to mono, trim silence, normalize to 95% peak, and retain sounds that fit the 11.8-second limit. Show a warning when sounds are omitted.
5. Export mono 16-bit/44.1kHz AIFC (`sowt`), with 24 metadata slots, exclusive contiguous boundaries scaled by 4058, no inserted gaps, and `drum_version: 2`.

The output can contain fewer than 24 sounds if generation fails or the duration budget is exhausted. The rendered sound keeps its planned name even when earlier sounds fail. Cancelling prevents that run from changing a later run; requests already sent to a provider can still finish and be charged.
