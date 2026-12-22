---
title: "How we scale messages, and why we're trying Elixir"
description: "How one Gangio message reaches everyone at once: shared connections, back-pressure, combined database reads, and why we're testing an Elixir gateway."
date: 2026-12-22T15:00:00Z
cover: /blog/covers/scale.webp
tags: ["engineering"]
coverAlt: "Handheld consoles, chat bubbles and stars arranged like a network on a purple dithered background"
faq:
  - q: "Is Gangio written in Elixir?"
    a: "Not mainly. Most of our server is Rust. We're testing an Elixir gateway for live connections next to the Rust one that serves everyone today."
  - q: "Can I read the code?"
    a: "Yes. Backplane, our scaling library, is open source on GitHub under the MIT licence, and so is our web app under the AGPLv3."
---

Sending a message is easy. Getting it to everyone at the same moment is the hard part.

Say you post in a server where 1,000 people are online. You sent one message, but the server has to deliver 1,000. If ten people talk at once, that's 10,000 deliveries. This post is about how we handle that, what we borrowed from others, and why there's some Elixir running next to our Rust.

## The path of a message

1. Your app sends the message to our **API**, written in Rust.
2. The API checks your permissions and saves the message in **MongoDB**.
3. It announces the message on **Redis**, once.
4. Our **gateway** hears it and passes it to every connected person who can see the channel.

The gateway is where scale hurts, so that's where we started.

## One listener instead of thousands

The software we built on opened a separate Redis connection for every person online. With 10,000 people, that means 10,000 connections, and Redis writes the same message again and again.

We changed that. Each gateway now keeps **one** connection to Redis. A message arrives once, is read once, and is then shared in memory with everyone on that gateway.

```
Before:  Redis ──> person 1
         Redis ──> person 2
         Redis ──> person 3 …

After:   Redis ──> gateway ──> everyone connected to it
```

Discord wrote about the same idea years ago: send a message once to each machine, then spread it out locally.

## Slow connections can't hurt fast ones

Some people are on a train with one bar of signal. Their messages pile up while they wait. If we let that pile grow, one slow phone could use up the server's memory.

So every connection has a limit of 2,048 waiting events. Go past it, and we close that connection. The app reconnects by itself and catches up.

## Saying no quickly

When too many people ask for something heavy, like message history or search, the worst thing a server can do is let them all wait. Everything times out, everyone tries again, and it gets worse.

We set a limit on how many of those requests run at once. Past it, the server says "busy" straight away and the app tries again a moment later. In normal use nobody ever sees this.

## Asking the database once

Somebody pings a whole server, and hundreds of people open the same channel in the same second. They all need the same messages.

Instead of asking the database hundreds of times, we ask once and share the answer. Nothing is kept afterwards, so nobody sees old messages.

We put all three of these into a small library called [Backplane](https://github.com/Gangio-App/Backplane). It's open source, and you're welcome to use it.

## So why Elixir?

Elixir runs on the Erlang virtual machine, which was built for telephone networks. Its job was to hold huge numbers of connections open and never go down. A chat gateway is a very similar problem.

Three things make it interesting to us:

- **Every connection gets its own tiny process.** They're cheap, so having a great many of them is normal.
- **Crashes stay small.** If one connection hits a bug, only that one restarts. Nobody else notices.
- **Machines can work together.** Spreading people over several servers is part of the platform, not something you bolt on.

Rust gives us speed and tight control over memory. Elixir gives us a calm way to manage a crowd. They're good at different things.

## Where we are today

We want to be straight about this: **everyone on Gangio still uses the Rust gateway.** The Elixir one is a trial.

It runs beside the real one and receives the same live events. To make that possible we wrote a small bridge, also in Elixir. It listens to Redis, translates each event, and hands it to the new gateway through a message queue. The rest of our system doesn't know it's there.

That lets us compare the two with real traffic and no risk. If Elixir wins, we switch. If Rust keeps up, we've learned something and turned nothing upside down.

## What comes next

- **More than one API server**, with each channel always handled by the same one, so shared reads keep working.
- **Better search**, with a proper queue so no message is missed when it's busy.
- **Splitting the database by channel**, once a single one isn't enough. We aren't close to that yet.

We add these when we need them, not before. A simple system you understand beats a clever one you don't.

New here? Start with [how we build Gangio](/blog/engineering/how-we-build-gangio).
