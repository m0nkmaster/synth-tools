# Roadmap and current limits

Implemented: server-side AI proxy, MIDI input, step sequencer, layered synthesis, shared effects, light/dark themes, sample analysis, pack export, and USB slot management.

The visual node editor is a layout experiment and does not synthesize its graph. Multiple independent LFOs, arbitrary modulation routing, MIDI CC mapping, and a signal-level noise gate are not implemented. Offline gating is timed; live MIDI omits it.

Deployment follow-up: the public Lambda AI endpoint still needs an operator-chosen authentication and distributed spending/rate-limit policy. Provider keys are server-side, but anyone able to reach that endpoint can submit a request.

Historical plans under `wip-docs/` describe earlier implementations and are not current specifications.
