import { WebSocketServer } from 'ws';

let wssInstance = null;
const activeSockets = new Set();

export function attachWebSocketServer(server, path = '/ws') {
  const wss = new WebSocketServer({ server, path });
  wssInstance = wss;

  wss.on('connection', (socket) => {
    activeSockets.add(socket);
    socket.send(
      JSON.stringify({
        type: 'WS_CONNECTED',
        timestamp: new Date().toISOString(),
        payload: { message: 'Canal en tiempo real BioRescate AI activo' },
      })
    );

    socket.on('close', () => {
      activeSockets.delete(socket);
    });
    socket.on('error', () => {
      activeSockets.delete(socket);
    });
  });

  return wss;
}

export function broadcastEvent(type, payload) {
  const message = JSON.stringify({
    type,
    timestamp: new Date().toISOString(),
    payload,
  });

  let sentCount = 0;
  for (const client of activeSockets) {
    if (client.readyState === 1) {
      client.send(message);
      sentCount += 1;
    }
  }
  return sentCount;
}

export function getWebSocketStats() {
  return {
    initialized: Boolean(wssInstance),
    connectedClients: activeSockets.size,
  };
}
