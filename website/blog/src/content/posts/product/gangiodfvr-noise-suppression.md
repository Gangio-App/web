---
title: "GangioDFVR: noise suppression that stops chewing"
description: "Meet GangioDFVR, our new noise suppression. It cuts chewing, keyboards and background noise. See what changed, our benchmark and how to turn it on."
date: 2026-12-24T00:40:25Z
cover: /blog/covers/silence.webp
tags: ["voice"]
coverAlt: "A ghost eating popcorn on the left, sound bars that fade to a flat line, and a calm cat with a headset on the right"
faq:
  - q: "Do my friends need to turn it on too?"
    a: "Noise suppression cleans the mic of the person using it. If you can hear a friend eating, that friend needs to pick Enhanced in their own voice settings."
  - q: "Does my voice get sent anywhere to be cleaned?"
    a: "No. The filter runs on your own device, before your voice is sent to the call."
  - q: "Is this Krisp?"
    a: "No. GangioDFVR is built on DeepFilterNet3, an open source noise filter, together with a voice check we added."
  - q: "Can I use it for music?"
    a: "Turn noise suppression off for music. Enhanced only lets voices through, so it will treat instruments as noise."
---

We've all been in that call. Someone opens a bag of chips, and suddenly it's the only thing you can hear.

So we built **GangioDFVR**, short for Gangio Deep Filter Voice Reducer. It listens for your voice and stays closed for almost everything else. You get it by picking **Enhanced** in your voice settings.

## What changed

- **A much stronger filter.** GangioDFVR is built on DeepFilterNet3, an open source filter that uses a neural network. Before, Enhanced used RNNoise, which is smaller and older.
- **A voice check.** Chewing is loud and close to the mic, so a filter that only looks at volume lets it in. The new check opens your mic for speech, not for loud sounds.
- **Volume is evened out after the noise is gone.** Automatic gain used to come first, which could turn the noise up too.
- **Quiet mics work.** The filter adjusts itself to your mic, so soft voices aren't mistaken for noise.
- **A better mic test.** Record yourself, then play back what others hear next to the original.
- **It knows your computer.** If your device is too slow for the new filter, Gangio uses the lighter one instead and tries again later.

Two more things in this update:

- **Mouse buttons as shortcuts.** Mute, push to talk and everything else under **Keybinds** can now sit on your side buttons. Left and right click work together with Ctrl or Alt.
- **Tooltips show your own shortcuts.** Mute, deafen, settings and inbox used to show the default keys, even after you changed them.

## The benchmark

We tested with real recordings of people eating, typing and talking from FSD50K, a public sound library.

![Sound waves before and after GangioDFVR. Someone eating becomes silence, someone typing becomes almost silent, and when someone talks while another person eats, the voice stays](/blog/img/gangiodfvr-before-after.webp)

These are real sounds from our test, run through GangioDFVR. On the left is what went in, on the right is what came out. Not every recording ends up this quiet, so here are the averages:

![Benchmark: chewing gets 28 dB quieter and typing 20 dB quieter. 97% of a normal voice, 97% of a quiet mic and 94% of a voice while someone chews gets through](/blog/img/gangiodfvr-benchmark.webp)

| Test | Result |
| --- | --- |
| Chewing | 28 dB quieter |
| Keyboard typing | 20 dB quieter |
| Normal speech | About 97% kept |
| Speech on a quiet mic | About 97% kept |
| Talking while someone chews | About 94% kept |
| Added delay | About 61 ms |
| Processor use | 19 to 30% of one core, on a dual-core laptop chip from 2015 |

Every 10 dB sounds roughly half as loud, so 28 dB is the difference between a crunch in your ear and something you'd struggle to notice. In most of the chewing recordings, nothing was left at all.

**How we measured:** chewing is the average over 10 recordings, through the whole chain. Typing is 8 recordings through the filter alone. For speech, we counted how many 10 ms pieces of someone talking still came through, using recordings joined into one long stream with room noise behind them.

### What it can't do yet

- If you chew and talk at the same time, some of the chewing can still come through.
- Other people talking near you are voices too, so they aren't removed.
- Speech came out of the filter a few decibels quieter in our test. Automatic gain, which is on by default, turns it back up.
- It needs more processor than before. With heavy programs open, that same laptop couldn't keep up, which is why the lighter filter takes over when that happens.

## Who we have to thank

GangioDFVR is built on other people's open source work:

- **[DeepFilterNet3](https://github.com/Rikorose/DeepFilterNet)** by Hendrik Schröter, Tobias Rosenkranz, Alberto N. Escalante-B. and Andreas Maier. It does the noise removal itself.
- **[RNNoise](https://gitlab.xiph.org/xiph/rnnoise)** by Jean-Marc Valin, Mozilla and Xiph.Org, through Joe Neeman's **[nnnoiseless](https://github.com/jneem/nnnoiseless)**. It tells our voice check whether someone is speaking.
- **[tract](https://github.com/sonos/tract)** by Mathieu Poumeyrol, Sonos and contributors. It runs the model on your device.
- **[FSD50K](https://zenodo.org/records/4060432)** and the people of [Freesound](https://freesound.org), whose recordings we tested with.

We added the voice check, the level matching and the speed check. The code is open too: [GangioDFVR on GitHub](https://github.com/Gangio-App/GangioDFVR), with every license listed.

## How to turn it on

1. Open **User Settings**, then **Voice**.
2. Under **Noise suppression**, pick **Enhanced**.
3. Scroll to **Mic test**, press **Let's check** and eat something crunchy.
4. Press **Stop**, then compare **Others hear** with **Original**.

It works in the browser and in the [desktop app](/download). The phone apps don't have it yet.

For the rest of your setup, read [the best voice settings for a clear mic](/blog/guides/best-voice-settings). If something sounds off, [tell us](/contact) and mention which mic you use.
