// Gangio • Node.js 22.4+ • Run on your machine, never in a browser.
const token = process.env.GANGIO_BOT_TOKEN;
const channel = process.env.GANGIO_CHANNEL_ID;
if (!token || !channel) throw Error("Set GANGIO_BOT_TOKEN and GANGIO_CHANNEL_ID");
const base = "https://gangio.chromemt2.fun";
const headers = { "X-Bot-Token": token, "Content-Type": "application/json" };
const me = await fetch(base + "/api/users/@me", { headers });
if (!me.ok) throw Error("Bot login failed (HTTP " + me.status + ")");
const self = (await me.json())._id;
const socket = new WebSocket(base.replace("https:", "wss:") + "/ws?format=json");
const send = data => socket.send(JSON.stringify(data));
let timer, nextReply = 0;
socket.onopen = () => send({ type: "Authenticate", token });
async function handle(event) {
  if (event.type === "Bulk") {
    for (const item of event.v) await handle(item);
  } else if (event.type === "Ready") {
    console.log("Ready. Type !ping in the selected channel.");
    clearInterval(timer);
    timer = setInterval(() => send({ type: "Ping", data: Date.now() }), 20000);
  } else if (event.type === "Error") {
    console.error("Gateway rejected the request. Check the token.");
    socket.close();
  } else if (event.type === "Message" && event.channel === channel &&
             event.author !== self && !event.webhook && event.content === "!ping" &&
             Date.now() >= nextReply) {
    nextReply = Date.now() + 2000;
    const res = await fetch(base + "/api/channels/" + encodeURIComponent(channel) + "/messages", {
      method: "POST", headers, body: JSON.stringify({ content: "Pong! 🏓" })
    });
    if (res.status === 429) {
      const body = await res.json();
      nextReply = Date.now() + Math.max(2000, Number(body.retry_after) || 5000);
    }
    if (!res.ok) console.error("Message failed (HTTP " + res.status + ")");
  }
}
socket.onmessage = ({ data }) => handle(JSON.parse(data)).catch(e => console.error(e.message));
socket.onclose = () => {
  clearInterval(timer);
  console.log("Disconnected. Restart to reconnect.");
};
