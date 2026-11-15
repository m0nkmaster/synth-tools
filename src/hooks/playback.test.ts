import { afterEach, describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useStepSequencer } from './useStepSequencer';
import { useMidi } from './useMidi';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true });
Object.defineProperty(globalThis, 'document', { value: dom.window.document, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
afterEach(cleanup);

describe('playback lifecycle', () => {
  it('does not restart the sequencer timer on every step and releases on unmount', () => {
    const originalSetInterval = globalThis.setInterval;
    const originalClearInterval = globalThis.clearInterval;
    let tick = () => {};
    let timers = 0;
    globalThis.setInterval = ((callback: () => void) => { tick = callback; return ++timers; }) as unknown as typeof setInterval;
    globalThis.clearInterval = (() => {}) as typeof clearInterval;
    const released: number[] = [];
    try {
      const hook = renderHook(() => useStepSequencer({ onNoteOff: note => released.push(note) }));
      act(() => { hook.result.current.setStep(0, 60); hook.result.current.setStep(1, 62); });
      act(() => { hook.result.current.start(); hook.result.current.start(); });
      const started = timers;
      act(() => tick());
      expect(hook.result.current.currentStep).toBe(1);
      expect(timers).toBe(started);
      hook.unmount();
      expect(released).toEqual([60, 62]);
    } finally {
      globalThis.setInterval = originalSetInterval;
      globalThis.clearInterval = originalClearInterval;
    }
  });

  it('releases held MIDI notes on selection changes and ignores short messages', async () => {
    const input = { id: 'keys', name: 'Keys', state: 'connected', onmidimessage: null } as unknown as MIDIInput;
    const access = { inputs: new Map([['keys', input]]), onstatechange: null } as unknown as MIDIAccess;
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => access, configurable: true });
    const released: number[] = [];
    const started: number[] = [];
    const hook = renderHook(() => useMidi({ onNoteOn: note => started.push(note.note), onNoteOff: note => released.push(note.note) }));
    await act(async () => {});
    act(() => {
      input.onmidimessage?.call(input, { data: new Uint8Array([0x90, 61]) } as MIDIMessageEvent);
      input.onmidimessage?.call(input, { data: new Uint8Array([0x90, 60, 100]) } as MIDIMessageEvent);
    });
    expect(started).toEqual([60]);
    act(() => hook.result.current.selectDevice(null));
    expect(released).toEqual([60]);
    expect(input.onmidimessage).toBeNull();
    hook.unmount();
    expect(access.onstatechange).toBeNull();
  });
});
