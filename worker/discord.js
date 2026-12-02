import { activityDisconnected } from '../src/lib/activity.js';

// One short Gateway session per poll. Only the target member's status is retained.
export async function discord(env) {
  const { DISCORD_GUILD_ID: guild, DISCORD_USER_ID: user } = env;
  if (!guild || !user) return activityDisconnected;
  const token = await env.DISCORD_BOT_TOKEN?.get();
  if (!token) return activityDisconnected;
  const signal = AbortSignal.timeout(20000);
  const response = await fetch('https://gateway.discord.gg/?v=10&encoding=json', {
    headers: { Upgrade: 'websocket' }, signal,
  });
  const socket = response.webSocket;
  if (!socket) throw new Error('Discord Gateway unavailable');
  const nonce = crypto.randomUUID().replaceAll('-', '');
  let heartbeat;
  let sequence = null;
  const send = (op, d) => socket.send(JSON.stringify({ op, d }));
  const beat = () => send(1, sequence);
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Discord presence unavailable'));
      signal.addEventListener('abort', fail, { once: true });
      socket.addEventListener('error', fail);
      socket.addEventListener('close', fail);
      socket.addEventListener('message', ({ data }) => {
        try {
          const { op, t, d, s } = JSON.parse(data);
          sequence = s ?? sequence;
          if (op === 10) {
            heartbeat = setTimeout(() => {
              beat();
              heartbeat = setInterval(beat, d.heartbeat_interval);
            }, Math.random() * d.heartbeat_interval);
            send(2, { token, intents: 1 | (1 << 8), properties: { os: 'linux', browser: 'uvu1.me', device: 'uvu1.me' } });
          } else if (op === 1) beat();
          else if (op === 7 || op === 9) fail();
          else if (t === 'GUILD_CREATE' && d.id === guild && !d.unavailable) {
            send(8, { guild_id: guild, user_ids: [user], presences: true, nonce });
          } else if (t === 'GUILD_MEMBERS_CHUNK' && d.guild_id === guild && d.nonce === nonce) {
            if (!d.members.some(member => member.user.id === user)) return fail();
            const status = d.presences?.find(p => p.user.id === user)?.status ?? 'offline';
            const text = { online: 'オンライン', idle: '退席中', dnd: '取り込み中', offline: 'オフライン' }[status];
            if (text) resolve({ text });
            else fail();
          }
        } catch { fail(); }
      });
      socket.accept();
      if (signal.aborted) fail();
    });
  } finally {
    clearTimeout(heartbeat);
    clearInterval(heartbeat);
    socket.close(1000, 'Poll complete');
  }
}
