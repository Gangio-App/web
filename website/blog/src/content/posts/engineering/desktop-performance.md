---
title: "Gangio Desktop 1.7.11: what happens when 600 names animate?"
description: "We measured animated names, chat cache limits and local video delivery in Gangio Desktop benchmarks. See the chart, test conditions and tradeoffs."
date: 2026-12-28T16:55:00Z
cover: /blog/covers/desktop-performance.webp
coverAlt: "Gangio’s headphone ghost floats beside a mint waveform against a purple dithered background."
tags: ["engineering", "desktop", "performance", "streaming"]
---

A long member list might contain 600 animated names. If you can see only 20, how much work should your computer do for the other 580?

In Gangio Desktop 1.7.11, we changed how the app handles animations outside your view. In a deliberately busy test, the new code made **86% fewer animation updates per second**. Here's how we measured that and what it means during a screen share.

## What changed in the member list

We ran the old and new animation code in Chromium 145 with a 960 × 720 window. The test stacked 600 names in 36-pixel rows and animated their opacity. We alternated the order over five pairs of runs, allowing 1.2 seconds to warm up before each four-second sample.

![Median animation updates per second fell from 3,835 to 532. Main-thread task time fell from 999.8 to 396.9 milliseconds per second.](/blog/images/desktop-performance.png)

The first measure counts how often the code updates animation time. The second measures how much of each second the browser’s main thread spent running tasks. At the median, it spent about **603 fewer milliseconds per second** on tasks in this test. That leaves more time for input and drawing the interface. A shorter list or a different computer can give very different results.

## What happened to the video?

We also sent a moving canvas through a local WebRTC connection using VP8 while the list was animating. Across three runs per version, the receiver decoded a median **43.3 frames per second before and 42.2 after**. The browser adapted the video resolution between runs. One earlier run dropped as low as 10.1 frames per second.

That small sample gives us no evidence of a stream FPS improvement. The test ran on one computer, without a remote viewer, a live game or an internet connection between peers. We can see that the interface did less work, but video delivery also depends on the encoder, network and receiver.

## How much chat history stays in memory?

In a separate replay, we visited 48 synthetic chats with 50 messages each. The old cache retained 32 inactive chats, or 1,600 message entries. The tighter limit retained 12 chats, or 600 entries. A simulated memory-pressure signal brought that down to three chats and 150 entries.

The tradeoff is that returning to an older conversation may require fetching its history again. Your messages stay on the server. These counts describe the cache, so they cannot tell us how many megabytes the entire app saved.

## A quick estimate for previews

Imagine 20 thumbnails, each holding one uncompressed frame at four bytes per pixel. At 480 × 270 they need about 9.9 MiB. At 320 × 180 they need about 4.4 MiB. That estimate excludes decoder buffers and GPU copies. It illustrates why preview size matters even when the main stream stays large.

To try the changes, update Gangio Desktop and use the gamepad button beside your voice controls to choose Performance Mode. If a stream still stutters, compare the same scene with the same viewer and quality settings. Include your stream resolution and the encoder information from diagnostics when you report it.
