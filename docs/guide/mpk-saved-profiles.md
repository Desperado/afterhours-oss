# Saved Akai setups

In **Performance → USB MIDI + MIDI Learn**, choose your keyboard under **Saved Akai setup** and click **Restore mappings and sound**. This applies the selected setup to the connected keyboard in Afterhours. It replaces the app's active MIDI mappings, synth patch, keyboard settings, controller settings and output volume. Both snapshots use full app output volume.

| Keyboard | Saved sound | Input and controls |
| --- | --- | --- |
| [MPK mini IV](../../web/profiles/mpk-mini-iv.json) | Mirrorball clav | Select DAW mode on the keyboard. Afterhours uses the IV's MIDI and DAW ports for keys, pads, knobs and feedback. The mod wheel controls motion. |
| [MPK mini Plus (original)](../../web/profiles/mpk-mini-plus.json) | Forest chorus | Select AFTERHOURS in slot 8. The app uses Generic MIDI on Plus Port 1. Keys on channel 1 and bank A pads on channel 10 (notes 36–43) play the synth. |

The two snapshots are independent. To keep later edits separate on macOS, launch the app with a different data directory for each controller, for example:

```sh
open -n -a AFTERHOURS --args "--data-dir=$HOME/Library/Application Support/Afterhours mini Plus"
open -n -a AFTERHOURS --args "--data-dir=$HOME/Library/Application Support/Afterhours mini IV"
```

Open the matching instance when using each keyboard. After a restart, connect USB MIDI again. For the original Plus, select **MPK mini Plus Port 1** as the input.

## Original Plus hardware program

If slot 8 already holds AFTERHOURS, select it. For a fresh keyboard, back up slot 8 with the MPK mini Plus Program Editor first. Our test keyboard had **MinorPads** there. Save any edits or sequence in temporary RAM too. Open [AFTERHOURS.mpkminiplus](../controllers/AFTERHOURS.mpkminiplus) in the editor and send it to **Program 8**. Select slot 8 on the keyboard. Its program and knob labels survive a power cycle.

| Control | MIDI message on channel 1 | Assignment |
| --- | --- | --- |
| K1–K4 | CC 70–73 | Cutoff, Resonance, Drive, Chorus |
| K5–K8 | CC 74–77 | Attack, Release, Delay, Reverb |
| ◀◀ / ▶▶ | CC 115 / 116 | Browse previous / next song |
| Stop / Play / Rec | CC 117 / 118 / 119 | Stop, play the selected song, record or finish a performance take |

## Song titles on the original Plus

Select slot 8, turn on **Show song titles on the original Plus**, allow SysEx, and press **Home** on the keyboard. Browse with ◀◀ or ▶▶. The title appears in the 16-character program name field. Turning a knob still shows its assigned label.

The app reads the saved slot and the current RAM program before sending a RAM-only name change. It checks the program and sequence against the tested preset, then reads RAM back to verify the transfer. Finish hardware sequencing or editing before enabling this feature. If the check reports a different program, save any RAM edits, reselect slot 8 and enable song titles again. Enable it once per session. Reselecting slot 8 restores the AFTERHOURS title.
