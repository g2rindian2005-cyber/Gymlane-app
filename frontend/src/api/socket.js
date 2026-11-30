// Shared Socket.IO client for live notifications.
//
// The backend emits a 'notification' event to the room `user:<id>` whenever
// a notification is created (see backend/src/services/notify.js). The bell
// subscribes to it so the unread badge updates without a page refresh.
//
// Connection target: the same origin as the API. The API base URL is
// VITE_API_URL || '/api' (see api/client.js); when it is a full URL we
// take its origin, otherwise the page origin. Path /api/socket.io so the
// ALB's /api/* rule routes socket traffic to the backend — the server
// listens on the same path (backend/src/index.js).
import { io } from 'socket.io-client';

let socket = null;

function socketOrigin() {
  const base = import.meta.env.VITE_API_URL || '/api';
  if (base.startsWith('http://') || base.startsWith('https://')) {
    return new URL(base).origin;
  }
  return window.location.origin;
}

export function getSocket() {
  if (!socket) {
    socket = io(socketOrigin(), {
      path: '/api/socket.io',
      autoConnect: false,
      reconnection: true,
    });
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) socket.disconnect();
}
