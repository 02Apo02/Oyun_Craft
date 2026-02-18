import Pusher from 'pusher';
import PusherClient from 'pusher-js';

// Server-side Pusher
export const pusherServer = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS: true,
});

// Client-side Pusher (for API routes if needed)
export const pusherClient = new PusherClient(process.env.NEXT_PUBLIC_PUSHER_KEY, {
  cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
});

// Channel names
export const CHANNELS = {
  GLOBAL_CHAT: 'global-chat',
  AVIATOR: 'aviator-game',
  GAME_ROOM: (gameId) => `game-room-${gameId}`,
  USER: (userId) => `user-${userId}`,
};

// Event names
export const EVENTS = {
  CHAT_MESSAGE: 'chat-message',
  GAME_STATE: 'game-state',
  AVIATOR_CRASH: 'aviator-crash',
  AVIATOR_FLYING: 'aviator-flying',
  AVIATOR_BET: 'aviator-bet',
  AVIATOR_CASHOUT: 'aviator-cashout',
  USER_BALANCE: 'user-balance',
  SYSTEM_MESSAGE: 'system-message',
};

export async function triggerEvent(channel, event, data) {
  try {
    await pusherServer.trigger(channel, event, data);
  } catch (error) {
    console.error('Pusher trigger error:', error);
  }
}
