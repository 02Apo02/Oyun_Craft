import Link from 'next/link';
import { useState, useEffect } from 'react';

export default function GameCard({ game }) {
  const [playerCount, setPlayerCount] = useState(game.players);

  useEffect(() => {
    // Simulate live player count updates
    const interval = setInterval(() => {
      setPlayerCount(prev => {
        const change = Math.floor(Math.random() * 5) - 2;
        return Math.max(0, prev + change);
      });
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  return (
    <Link href={`/game/${game.id}`}>
      <div className="group relative overflow-hidden rounded-2xl bg-slate-800 border border-slate-700 hover:border-slate-500 transition-all duration-300 hover:transform hover:scale-105 cursor-pointer">
        {/* Gradient Background */}
        <div className={`absolute inset-0 bg-gradient-to-br ${game.color} opacity-10 group-hover:opacity-20 transition-opacity`} />

        {/* Content */}
        <div className="relative p-6">
          {/* Icon */}
          <div className="text-6xl mb-4 transform group-hover:scale-110 transition-transform duration-300">
            {game.image}
          </div>

          {/* Title */}
          <h3 className="text-xl font-bold text-white mb-2">{game.name}</h3>

          {/* Description */}
          <p className="text-slate-400 text-sm mb-4 line-clamp-2">
            {game.description}
          </p>

          {/* Stats */}
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-1 text-slate-300">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span>{playerCount} aktif</span>
            </div>
            <div className="text-slate-400">
              Min: {game.minBet}₺
            </div>
          </div>

          {/* Play Button */}
          <div className="mt-4">
            <button className={`w-full py-2 rounded-lg bg-gradient-to-r ${game.color} text-white font-semibold opacity-90 group-hover:opacity-100 transition-opacity`}>
              Oyna
            </button>
          </div>
        </div>

        {/* Hover Effect */}
        <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
      </div>
    </Link>
  );
}
