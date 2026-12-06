---
name: afterhours-mpk
description: Adapt and test Akai MPK mini IV and original MPK mini Plus controllers in Afterhours. Use for saved profiles, MIDI mappings, transport, on-device display feedback, and hardware or packaged-build regression checks.
---

# Afterhours MPK

Work from the requested Afterhours checkout or build. Identify the model from the USB input/output names and the controller's mode. The **mini IV** uses a keys port plus a DAW port with a native handshake. The **original mini Plus** uses Generic MIDI on Plus Port 1 and a hardware program. The on-screen emulator models the **Plus II**. Close it before testing a physical controller.

## Adapt a profile

- Read `docs/guide/mpk-saved-profiles.md` and the matching file in `web/profiles/` at the target revision. Use the actual snapshot for patch, volume, knob targets and pad behavior. The native IV controls are documented in `docs/guide/mpk-mini-plus-ii.md`.
- For a single event use the live MIDI readout in Performance (`#performance-midi-monitor`). It shows only the latest message. For an ordered pad or knob sweep, start a passive CoreMIDI or Web MIDI capture on the candidate ports before asking the player to move controls. Capture port, message type, channel, note or CC, and press/release or value range. Use those observations to distinguish duplicate ports, button releases, relative knob increments and absolute values. Change the narrowest applicable layer: saved assignments in the model's JSON, input routing in `web/performance-midi.js`, native protocol in `web/mpk-protocol.js` and `web/performance-mpk.js`, or profile restore in `web/performance-device.js`.
- Preserve the other model's behavior. For a new runtime asset check both `app.py` routing and `desktop/web-assets.json` packaging. Keep portable mappings separate from Mac MIDI endpoint IDs, device backups and local app data.
- The original Plus OLED workaround in `web/mpk-plus-display.js` verifies slot 8 and live RAM before writing a temporary 16-character program name, then checks the readback. Preserve these guards and the sequencer data. If RAM differs, stop and let the player save edits. For an explicitly requested persistent program change, identify the destination with the player, back up an occupied slot, then use the Akai Program Editor. A previous player's choice of slot 8 does not authorize overwriting another keyboard.

## Check a build without hardware

Run commands from the repo root. For a downloaded Mac build, resolve the requested source commit and its successful ARM64 artifact, verify the published checksum, and launch the app by its full path. Confirm the running bundle and local backend. To compare the bundled controller assets with that commit, run the helper from this skill directory:

```sh
bash scripts/check-mac-bundle.sh "$app_path" "$repo_path" "$build_commit"
```

The helper checks the two snapshots and the routing, restore and feedback modules. Run the existing tests from a matching checkout:

```sh
node --test tests/mpk-protocol.test.js tests/performance-midi.test.js
npm test -- tests/e2e/mpk-saved-profiles.spec.js tests/e2e/mpk-native.spec.js tests/e2e/mpk-mini-plus-ii.spec.js
```

The saved-profile test simulates ports with a recorded Plus slot readback. It covers restore, title writes and refusal on unexpected program data or RAM edits. When testing changes to readback, wait for the returned RAM image before simulating the next hardware edit.

## Check a connected controller

1. Open **Performance → USB MIDI + MIDI Learn**. If the task calls for restoring a setup, choose the exact model under **Saved Akai setup → Restore mappings and sound**. Restore replaces the active app mappings, patch, controller and keyboard settings, and output volume. Use a separate app data directory when preserving the player's current setup matters. Both saved setups use full app volume, so check the listening level before the sound test.
2. With the monitor ready, ask the player to press and release three distinct keys, tap pads A1–A8 one at a time, then turn K1–K8 in order both ways. Match each event to the actual synth, drum or parameter response. Check note releases and ask which output the player heard. If one control is missing, retest just that control.
3. On the **mini IV**, select DAW mode and confirm the native handshake before checking feedback. Test song browsing with Shift + Bank, Play/Stop and the mod wheel. Ask what appeared on the hardware display when browsing or turning a knob.
4. On the **original Plus**, select the installed AFTERHOURS program. For the shipped profile, verify keys on channel 1, bank A pads on channel 10, K1–K8 on CC70–77, and previous/next/stop/play/record on CC115–119. Check that each button press produces one action. Verify K1 shows Cutoff and K8 shows Reverb. For song titles, enable the session's opt-in display control, allow SysEx, press Home and browse. Compare the physical title with the selected song. When checking persistence, reconnect, reselect slot 8 and repeat a key, pad and knob; re-enable temporary title feedback for the new session.
5. Report the build commit, model, observed ports and results. Attribute audible output and OLED text to the player's observations. If the controller is absent, complete the software checks and mark the physical checks pending.
