---
title: "How we build Gangio"
description: "The tools behind Gangio, how a message and a voice call travel, how we cut idle processor use by 80%, and how we plan to grow without slowing down."
date: 2026-12-21T12:00:00Z
cover: /blog/covers/build.webp
tags: ["engineering"]
coverAlt: "The Gangio ghost wearing a headset on a purple dithered background"
---

Chat apps look simple. You type, a friend reads it. Behind that is a lot of moving software, and we'd like to show you ours.

## Standing on open source

Gangio is built on [Stoat](https://stoat.chat), the open source chat platform formerly known as Revolt. It gave us a solid base for accounts, servers, channels and permissions. We've since added a lot of our own on top: voice features, the shop, profiles, 3D rooms and the desktop app.

Our changes are open too. You can read the code on [GitHub](https://github.com/Gangio-App), and see who we owe thanks to on our [open source page](/open-source).

## The pieces

- **The app** is written in TypeScript with Solid. Solid updates only the part of the page that changed, which matters when a chat never stops moving.
- **The server** is mostly Rust. It checks who you are and what you're allowed to do, then saves and delivers your messages.
- **MongoDB** stores messages, servers and profiles. **Redis** passes live events around.
- **LiveKit** carries voice, video and screen sharing.
- **The desktop app** wraps the same web app and adds what a browser can't do: game detection, the overlay and push-to-talk inside games.

## What happens when you press Enter

1. The app shows your message right away, so it feels instant.
2. The server checks your permissions and saves it.
3. Everyone who can see the channel gets it over a connection that is already open.

The live part has its own story: [how we scale messages](/blog/engineering/how-we-scale-messages).

Voice takes a different path. It goes to a media server that forwards your audio to each person in the call, instead of your computer sending a copy to everyone.

## Making it fast

For 0.5.0 we stopped adding things for a while and measured what we had. The results surprised us.

| | Change |
| --- | --- |
| Opening a channel | About a third of the processor work |
| A chat left open | About 80% less processor use |

Most of that came from boring fixes. Animations kept running while nobody could see them. Some lists redrew when a single item changed. A few memory leaks made the app slower the longer you left it open. None of it was clever, and all of it was worth it.

## How we'll grow

Our rule is simple: **split things up only when they need it.** The app, files, live events and voice already run as separate services. That means we can add voice servers without touching chat, or give live events more room without moving the database.

We also watch what each feature costs before we ship it. A new decoration has to be small to download, and it has to rest when it's off screen.

## What's next

We'll keep writing about the interesting problems here. If you like reading code, [come and have a look](https://github.com/Gangio-App).
