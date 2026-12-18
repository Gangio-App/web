// Run with Node 24+ from packages/client using node --test scripts/recentHistory.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { RecentHistory } from "../components/app/interface/channels/text/RecentHistory.ts";

function fixture(overrides = {}) {
  const calls = [];
  return {
    id: "channel", type: "TextChannel", havePermission: () => true, calls,
    async fetchMessagesWithUsers(options) {
      calls.push(options);
      return { messages: [{ id: String(calls.length) }] };
    },
    ...overrides,
  };
}

test("shares an in-flight fetch and bypasses speculative data for jumps", async () => {
  const channel = fixture();
  const recent = new RecentHistory();
  recent.warm(channel);
  recent.warm(channel);
  assert.deepEqual(await recent.load(channel), [{ id: "1" }]);
  assert.equal(channel.calls.length, 1);
  recent.warm(channel);
  await recent.load(channel, "target");
  assert.deepEqual(channel.calls.at(-1), { limit: 30, nearby: "target" });
});

test("invalidation and reconnect discard pending results", async () => {
  for (const reset of [r => r.clear(), r => r.invalidate("channel")]) {
    const channel = fixture();
    const recent = new RecentHistory();
    recent.warm(channel);
    const loading = recent.load(channel);
    reset(recent);
    assert.deepEqual(await loading, [{ id: "2" }]);
  }
});

test("skips restricted, mature and voice channels", () => {
  for (const override of [{ havePermission: () => false }, { mature: true },
    { server: { mature: true } }, { isVoice: true }]) {
    const channel = fixture(override);
    new RecentHistory().warm(channel);
    assert.equal(channel.calls.length, 0);
  }
});

test("failed speculative fetch retries on demand", async () => {
  const channel = fixture();
  const fetch = channel.fetchMessagesWithUsers;
  channel.fetchMessagesWithUsers = async () => { throw Error("offline"); };
  const recent = new RecentHistory();
  recent.warm(channel);
  channel.fetchMessagesWithUsers = fetch;
  assert.deepEqual(await recent.load(channel), [{ id: "1" }]);
});

test("no more than two simultaneous speculative requests", () => {
  const recent = new RecentHistory();
  const channels = ["a", "b", "c"].map(id => fixture({ id }));
  channels.forEach(c => recent.warm(c));
  assert.deepEqual(channels.map(c => c.calls.length), [1, 1, 0]);
});
