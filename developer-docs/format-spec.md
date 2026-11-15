# OP-Z Drum Pack Format

This documents the format written by Synth Tools. Hardware compatibility should be checked with an OP-Z or TE Drum Utility after format changes.

## Audio and chunks

- Mono, 16-bit PCM, 44,100 Hz; at most 24 slices.
- Export limit: 11.8 seconds, leaving margin beneath the device's 12-second limit.
- AIFF uses big-endian PCM. The UI exports AIFC with little-endian `sowt` PCM.
- `FORM` contains the file type and total byte count minus 8.
- `COMM` contains channels, frame count, sample size, and a 10-byte extended sample rate with an explicit integer bit.
- AIFC also has `FVER` and compression information in `COMM`.
- `APPL` contains `op-1`, UTF-8 JSON, a null terminator, and even-size padding. It is inserted before `SSND`.
- `SSND` contains offset/block-size fields followed by sample bytes.

Parsing rejects chunks extending beyond their declared FORM boundary. Chunk sizes are unsigned and odd payloads require a padding byte. Updating metadata replaces `op-1` chunks while preserving unrelated chunks and sound bytes.

## Metadata

The writer emits `type: "drum"`, name, octave, and six arrays of exactly 24 entries: `start`, `end`, `pitch`, `playmode`, `reverse`, and `volume`. It also includes the TE effect/envelope fields defined in `src/audio/aiff.ts`.

AIFC exports use `drum_version: 2`. AIFF exports use the supplied metadata version (default 3).

Positions use the project's established scale of 4058:

```text
encoded = round(frame × 4058), clamped to 0x7ffffffe
frame = round(encoded / 4058)
```

End positions are exclusive. Adjacent slices share a boundary, with no inserted gap. Unused slots have start/end `0,0`.

| Parameter | Default written |
|---|---|
| Volume | 8192 |
| Pitch | 0 |
| Playmode | 12288 (Play Out) |
| Reverse | 8192 (forward) |

Provided per-slice playmodes are preserved for both formats. See [playmodes](../docs/features/playmodes.md) and [slice alignment](../docs/features/slice-alignment.md).

Implementation: `src/audio/aiff.ts`, `src/audio/pack.ts`, `src/utils/opz.ts`, and `src/config.ts`.
