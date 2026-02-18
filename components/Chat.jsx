import { useEffect, useState, useRef } from 'react';
import Pusher from 'pusher-js';

export default function Chat({ room = 'global' }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [user, setUser] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userData = JSON.parse(localStorage.getItem('user') || '{}');
    setUser(userData);

    // Load history
    fetch(`/api/chat/history?room=${room}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(res => res.json())
      .then(data => {
        if (data.messages) {
          setMessages(data.messages);
        }
      });

    // Pusher setup
    const pusher = new Pusher(process.env.NEXT_PUBLIC_PUSHER_KEY, {
      cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
    });

    const channel = pusher.subscribe('global-chat');
    channel.bind('chat-message', (data) => {
      setMessages(prev => [...prev.slice(-49), data]);
    });

    return () => {
      channel.unbind_all();
      channel.unsubscribe();
    };
  }, [room]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const token = localStorage.getItem('token');

    try {
      const res = await fetch('/api/chat/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: input, room }),
      });

      const data = await res.json();

      if (data.error) {
        alert(data.error);
      } else {
        setInput('');
      }
    } catch (error) {
      console.error('Send message error:', error);
    }
  };

  return (
    <div className="bg-slate-800/50 rounded-xl border border-slate-700 h-[600px] flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-slate-700">
        <h3 className="text-white font-semibold flex items-center gap-2">
          💬 Genel Sohbet
          <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full">
            Canlı
          </span>
        </h3>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg, idx) => (
          <div key={idx} className="text-sm">
            <span className="font-semibold text-yellow-400">
              {msg.username}
              {msg.vipLevel > 0 && (
                <span className="ml-1 text-xs bg-yellow-500 text-black px-1 rounded">
                  VIP{msg.vipLevel}
                </span>
              )}
            </span>
            <span className="text-slate-300 ml-2">{msg.message}</span>
            <span className="text-slate-600 text-xs ml-2">
              {new Date(msg.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={sendMessage} className="p-4 border-t border-slate-700">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Mesaj yaz..."
            maxLength={200}
            className="flex-1 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors"
          >
            Gönder
          </button>
        </div>
      </form>
    </div>
  );
}
