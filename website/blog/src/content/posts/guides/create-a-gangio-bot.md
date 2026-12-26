---
title: "How to create a Gangio bot with Node.js"
description: "Create a bot, invite it to a test server and run your first !ping command using Gangio’s GitHub starter, Node.js and the bot API."
date: 2026-12-26T11:55:00Z
cover: /blog/covers/first-bot.webp
coverAlt: "Gangio’s headphone ghost between a !ping command and a Pong reply"
tags: ["bots", "servers", "developers"]
faq:
  - q: "Does my computer need to stay on?"
    a: "If you run the program locally, yes. For an always-on bot, run it on a host that stays online."
  - q: "What should I do if I accidentally share my token?"
    a: "Reset it in My Bots under Keys, update the local .env file and restart the bot."
---

A good first bot has one job. You type `!ping` in a test channel and it answers **Pong! 🏓**. That one reply tells you the bot signed in, received a message and had permission to send one back.

## Give the bot a home

Open [My Bots](/settings/bots), choose **Create bot** and pick a username. Under **Share → Invite bot**, select a server you manage. Give the bot permission to see and write in one test channel.

If you need a place to experiment, [make a private server](/blog/guides/how-to-make-a-server) first.

## Run the starter

Install Node.js 22.4 or newer. Open the [Gangio bot starter on GitHub](https://github.com/Gangio-App/bot-starter) and choose **Use this template** or download the ZIP.

1. Copy `.env.example` to `.env` in the project folder.
2. Set `GANGIO_BOT_TOKEN` to the token from **My Bots → Keys**. Keep this file private.
3. Set `GANGIO_CHANNEL_ID` to the last part of the test channel's URL.
4. Open a terminal in the project folder and run `npm start`.
5. Wait for **Ready**, then type `!ping` in your test channel.

## Make it useful for your server

Open `ping-bot.mjs`, change `!ping` to `!rules` and replace the reply with a link to your rules. Save the file, stop the bot with Ctrl+C and run it again. Keep the checks that ignore the bot's own messages and webhooks.

If the bot stays quiet, check the channel ID and its role permissions. The [quickstart](/developers/quickstart) includes the complete source, and the [API reference](/developers/api) explains the gateway events and HTTP errors.
