import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import Pusher from 'pusher-js';
import Layout from '../../components/Layout';

export default function AviatorGame() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [gameState, setGameState] = useState('WAITING');
  const [multiplier, setMultiplier] = useState(1.00);
  const [betAmount, setBetAmount] = useState(10);
  const [autoCashout, setAutoCashout] = useState(2.00);
  const [hasBet, setHasBet] = useState(false);
  const [hasCashedOut, setHasCashedOut] = useState(false);
  const [winAmount, setWinAmount] = useState(0);
  const [history, setHistory] = useState([]);
  const [countdown, setCountdown] = useState(5);
  const planeRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userData = JSON.parse(localStorage.getItem('user') || '{}');

    if (!token) {
      router.push('/login');
      return;
    }

    setUser(userData);

    // Pusher setup
    const pusher = new Pusher(process.env.NEXT_PUBLIC_PUSHER_KEY, {
      cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
    });

    const channel = pusher.subscribe('aviator-game');

    channel.bind('aviator-flying', (data) => {
      setGameState('FLYING');
      setMultiplier(1.00);
      setHasCashedOut(false);
      setWinAmount(0);
    });

    channel.bind('multiplier-update', (data) => {
      setMultiplier(parseFloat(data.multiplier));
    });

    channel.bind('aviator-crash', (data) => {
      setGameState('CRASHED');
      setMultiplier(parseFloat(data.crashPoint));
      setHasBet(false);

      if (data.crashPoint) {
        setHistory(prev => [parseFloat(data.crashPoint).toFixed(2), ...prev.slice(0, 9)]);
      }

      // Reset for next round
      setTimeout(() => {
        setGameState('WAITING');
        setCountdown(5);
      }, 3000);
    });

    channel.bind('aviator-bet', (data) => {
      // Another player bet
    });

    channel.bind('aviator-cashout', (data) => {
      // Someone cashed out
    });

    // Countdown timer
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) return 5;
        return prev - 1;
      });
    }, 1000);

    return () => {
      channel.unbind_all();
      channel.unsubscribe();
      clearInterval(timer);
    };
  }, [router]);

  const placeBet = async () => {
    const token = localStorage.getItem('token');

    try {
      const res = await fetch('/api/games/aviator', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'bet',
          amount: betAmount,
          autoCashout: autoCashout > 0 ? autoCashout : null,
        }),
      });

      const data = await res.json();

      if (data.error) {
        alert(data.error);
      } else {
        setHasBet(true);
        setUser(prev => ({ ...prev, balance: prev.balance - betAmount }));
      }
    } catch (error) {
      console.error('Bet error:', error);
    }
  };

  const cashout = async () => {
    if (!hasBet || hasCashedOut || gameState !== 'FLYING') return;

    const token = localStorage.getItem('token');

    try {
      const res = await fetch('/api/games/aviator', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'cashout' }),
      });

      const data = await res.json();

      if (data.success) {
        setHasCashedOut(true);
        setWinAmount(data.winAmount);
        setUser(prev => ({ ...prev, balance: prev.balance + data.winAmount }));
      }
    } catch (error) {
      console.error('Cashout error:', error);
    }
  };

  // Calculate plane position
  const planeX = gameState === 'FLYING' ? Math.min((multiplier - 1) * 20, 80) : 0;
  const planeY = gameState === 'FLYING' ? Math.min((multiplier - 1) * 10, 40) : 0;

  return (
    <Layout user={user} balance={user?.balance}>
      <div className="max-w-4xl mx-auto">
        {/* Game Area */}
        <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden mb-6">
          {/* Multiplier Display */}
          <div className="relative h-96 bg-gradient-to-b from-slate-900 to-slate-800 flex items-center justify-center">
            {/* Grid lines */}
            <div className="absolute inset-0 opacity-20">
              {[...Array(10)].map((_, i) => (
                <div key={i} className="absolute w-full h-px bg-slate-500" style={{ top: `${i * 10}%` }} />
              ))}
            </div>

            {/* Multiplier */}
            <div className={`text-8xl font-bold font-mono transition-colors duration-200 ${
              gameState === 'FLYING' ? 'text-green-400' : 
              gameState === 'CRASHED' ? 'text-red-500' : 'text-white'
            }`}>
              {multiplier.toFixed(2)}x
            </div>

            {/* Plane */}
            {gameState !== 'WAITING' && (
              <div 
                ref={planeRef}
                className="absolute text-6xl transition-all duration-100"
                style={{
                  left: `${20 + planeX}%`,
                  bottom: `${30 + planeY}%`,
                  transform: `rotate(${Math.min(planeX * 0.5, 45)}deg)`,
                }}
              >
                ✈️
              </div>
            )}

            {/* Status */}
            <div className="absolute top-4 left-4">
              <div className={`px-4 py-2 rounded-full text-sm font-semibold ${
                gameState === 'WAITING' ? 'bg-yellow-500/20 text-yellow-400' :
                gameState === 'FLYING' ? 'bg-green-500/20 text-green-400' :
                'bg-red-500/20 text-red-400'
              }`}>
                {gameState === 'WAITING' ? `⏳ Sonraki tur: ${countdown}s` :
                 gameState === 'FLYING' ? '🚀 Uçuyor' :
                 '💥 Patladı'}
              </div>
            </div>
          </div>

          {/* History */}
          <div className="bg-slate-900/50 p-4 flex gap-2 overflow-x-auto">
            {history.map((h, i) => (
              <div key={i} className={`px-3 py-1 rounded-lg text-sm font-mono ${
                parseFloat(h) < 2 ? 'bg-red-500/20 text-red-400' :
                parseFloat(h) < 5 ? 'bg-yellow-500/20 text-yellow-400' :
                'bg-green-500/20 text-green-400'
              }`}>
                {h}x
              </div>
            ))}
          </div>
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Bet Controls */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-6">
            <h3 className="text-white font-semibold mb-4">Bahis</h3>

            <div className="space-y-4">
              <div>
                <label className="text-slate-400 text-sm">Miktar (₺)</label>
                <input
                  type="number"
                  value={betAmount}
                  onChange={(e) => setBetAmount(Number(e.target.value))}
                  min={1}
                  max={10000}
                  disabled={hasBet || gameState === 'FLYING'}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-3 text-white mt-1 disabled:opacity-50"
                />
              </div>

              <div>
                <label className="text-slate-400 text-sm">Otomatik Çekil (x)</label>
                <input
                  type="number"
                  value={autoCashout}
                  onChange={(e) => setAutoCashout(Number(e.target.value))}
                  min={1.01}
                  step={0.01}
                  disabled={hasBet || gameState === 'FLYING'}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-3 text-white mt-1 disabled:opacity-50"
                />
              </div>

              {!hasBet ? (
                <button
                  onClick={placeBet}
                  disabled={gameState === 'FLYING'}
                  className="w-full bg-green-500 hover:bg-green-600 text-white font-bold py-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Bahis Yap
                </button>
              ) : !hasCashedOut ? (
                <button
                  onClick={cashout}
                  disabled={gameState !== 'FLYING'}
                  className="w-full bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-4 rounded-lg transition-colors animate-pulse disabled:opacity-50"
                >
                  Çekil ({(betAmount * multiplier).toFixed(2)} ₺)
                </button>
              ) : (
                <div className="w-full bg-slate-600 text-white font-bold py-4 rounded-lg text-center">
                  Çekildi: {winAmount.toFixed(2)} ₺
                </div>
              )}
            </div>
          </div>

          {/* Game Info */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-6">
            <h3 className="text-white font-semibold mb-4">Nasıl Oynanır?</h3>
            <ul className="space-y-2 text-slate-400 text-sm">
              <li>1. Bahis miktarını belirle</li>
              <li>2. "Bahis Yap" butonuna tıkla</li>
              <li>3. Roket uçarken çarpan artar</li>
              <li>4. Patlamadan önce "Çekil"e bas</li>
              <li>5. Ne kadar geç çekilirsen, o kadar çok kazanırsın!</li>
            </ul>

            <div className="mt-6 p-4 bg-slate-700/50 rounded-lg">
              <div className="text-slate-400 text-sm">Provably Fair</div>
              <div className="text-xs text-slate-500 mt-1">
                Tüm oyunlar şifrelenmiş ve doğrulanabilir.
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
