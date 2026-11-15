# Audio Processing

## Import and conversion

`useSlices` accepts up to 24 files, each at most 50 MB. AIFF files use `convertToWav` before browser decoding. Duration, classification, and pitch analysis run for each file; contexts close after use. An undecodable or empty sample cannot become a ready slice.

`withFFmpeg` serializes complete jobs on the shared ffmpeg.wasm instance. Conversions overwrite their temporary output deliberately, check exit codes, and clean files after success or failure. FFmpeg writes AIFF with big-endian PCM or AIFC with little-endian `sowt` PCM directly.

`buildDrumPack` validates actual transcoded frame counts, rather than trusting displayed durations. It rejects packs beyond the lesser of the requested limit and 11.8 seconds. It never silently trims an overlength pack. Both formats use mono, 16-bit, 44.1 kHz audio.

## Analysis

`classifySamples` operates on sample arrays, using duration, spectral flatness, centroid, frequency-band energy, and harmonic concentration. Its labels are heuristics, not guaranteed instrument recognition.

`detectPitchSamples` shares a normalized autocorrelation implementation between file pitch detection and classification. It searches the configured 20–4186 Hz range over at most 8192 samples and selects the first strong local peak, with interpolation. Silence, short inputs, and weak periodicity return no pitch. Complex or noisy sounds can still yield uncertain estimates.

## Synthesis

`SoundConfig` supports oscillator, noise, FM operator, and Karplus–Strong layers. Each layer can have a filter, saturation, and amplitude envelope. A master filter, envelope, and LFO precede the effects chain:

`EQ → distortion → compressor → chorus → delay → reverb → offline timed gate`

FM uses separate operators: an operator with `modulatesLayer` routes its modulation output to another FM operator's frequency. `ratio` multiplies the base frequency and `modulationIndex` is 0–1. Bundled legacy FM presets have been migrated into explicit operator pairs.

Offline rendering includes bounded effect tails and optional peak normalization to 0.95. Zero velocity and zero layer gain remain silent. Pitch envelopes retain each oscillator's base frequency, including sub oscillators and FM ratios.

Live MIDI uses `RealtimeSynth`, releases voices on note-off, and stops chorus oscillators when rebuilding or disposing effects. Changing an effect reconnects held voices to the replacement chain. MIDI device changes release held notes. The step sequencer uses JavaScript timers and is not sample-accurate.

## Verification

Unit tests cover binary parsing, metadata, sample-based pitch/classification, configuration validation, storage, and graph construction. Web Audio mocks do not render real audio: browser checks are still needed for sound output, effect behavior, and FFmpeg integration. Physical OP-Z acceptance must be checked on the device.
