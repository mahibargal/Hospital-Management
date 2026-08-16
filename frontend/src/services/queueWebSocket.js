/** Single shared WebSocket per tab for queue updates (avoids duplicate turn alerts). */

const handlers = new Set();
const activeSubscribes = new Map();

let ws = null;
let reconnectTimer = null;
let pingTimer = null;
const connectionListeners = new Set();

function getWsUrl() {
  const token = localStorage.getItem('token');
  if (!token) return null;

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = import.meta.env.VITE_WS_HOST || window.location.host;
  return `${protocol}//${host}/ws?token=${encodeURIComponent(token)}`;
}

function subscribeKey(payload) {
  return `${payload.channel}:${payload.doctorId || ''}:${payload.date || ''}:${payload.patientId || ''}`;
}

function notifyConnection(connected) {
  connectionListeners.forEach((listener) => listener(connected));
}

function flushSubscribes() {
  if (ws?.readyState !== WebSocket.OPEN) return;
  for (const payload of activeSubscribes.values()) {
    ws.send(JSON.stringify({ type: 'subscribe', ...payload }));
  }
}

function startPing() {
  if (pingTimer) return;
  pingTimer = setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ping' }));
    }
  }, 25000);
}

function teardown() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
  clearInterval(pingTimer);
  pingTimer = null;
  ws?.close();
  ws = null;
  notifyConnection(false);
}

function shouldStayConnected() {
  return handlers.size > 0 || activeSubscribes.size > 0;
}

function connect() {
  if (!shouldStayConnected()) return;

  const url = getWsUrl();
  if (!url) return;
  if (ws?.readyState === WebSocket.OPEN || ws?.readyState === WebSocket.CONNECTING) return;

  ws = new WebSocket(url);

  ws.onopen = () => {
    notifyConnection(true);
    flushSubscribes();
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      handlers.forEach((handler) => {
        try {
          handler(msg);
        } catch {
          // ignore handler errors
        }
      });
    } catch {
      // ignore malformed messages
    }
  };

  ws.onclose = () => {
    ws = null;
    notifyConnection(false);
    if (shouldStayConnected()) {
      reconnectTimer = setTimeout(connect, 3000);
    }
  };

  ws.onerror = () => ws?.close();
}

function updateConnection() {
  if (shouldStayConnected()) {
    startPing();
    connect();
  } else {
    teardown();
  }
}

export function isQueueConnected() {
  return ws?.readyState === WebSocket.OPEN;
}

export function onQueueConnectionChange(listener) {
  connectionListeners.add(listener);
  listener(isQueueConnected());
  return () => connectionListeners.delete(listener);
}

export function registerQueueHandler(handler) {
  handlers.add(handler);
  updateConnection();
  return () => {
    handlers.delete(handler);
    updateConnection();
  };
}

export function queueSubscribe({ channel = 'queue', doctorId, date, patientId } = {}) {
  const payload = { channel, doctorId, date, patientId };
  const key = subscribeKey(payload);
  activeSubscribes.set(key, payload);
  updateConnection();
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'subscribe', ...payload }));
  }
  return () => {
    activeSubscribes.delete(key);
    updateConnection();
  };
}
