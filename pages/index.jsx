import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '../components/Layout';
import GameCard from '../components/GameCard';
import Chat from '../components/Chat';

const GAMES = [
  {
    id: 'aviator',
    name: 'Roket Kazası',
    description: 'Uçan rokete bahis yap, zamanında çekil!',
    image: '🚀',
    color: 'from-red-500 to-orange-600',
    players: 0,
    minBet: 1,
    maxBet: 10000,
  },
  {
    id: 'slot',
    name: 'Slot Makinesi',
    description: 'Klasik meyve slotu, büyük jackpotlar!',
    image: '🎰',
    color: 'from-yellow-500 to-red-600',
    players: 0,
    minBet: 10,
    maxBet: 1000,
  },
  {
    id: 'mines',
    name: 'Mayın Tarlası',
    description: 'Mayınlara basmadan elmasları topla!',
    image: '💎',
    color: 'from-blue-500 to-cyan-600',
    players: 0,
    minBet: 5,
    maxBet: 5000,
  },
  {
    id: 'dice',
    name: 'Zar Oyunu',
    description: 'Zarı at, tahminini yap, kazan!',
    image: '🎲',
    color: 'from-green-500 to-emerald-600',
    players: 0,
    minBet: 1,
    maxBet: 5000,
  },
  {
    id: 'plinko',
    name: 'Plinko',
    description: 'Topu bırak, çarpanları yakala!',
    image: '🔵',
    color: 'from-purple-500 to-pink-600',
    players: 0,
    minBet: 1,
    maxBet: 1000,
  },
  {
    id: 'okey',
    name: '101 Okey',
    description: 'Klasik Türk okeyi, 4 kişilik!',
    image: '🀄',
    color: 'from-orange-500 to-red-600',
    players: 0,
    minBet: 100,
    maxBet: 10000,
  },
  {
    id: 'backgammon',
    name: 'Tavla',
    description: 'Klasik tavla, 1v1!',
    image: '🎲',
    color: 'from-amber-600 to-yellow-700',
    players: 0,
    minBet: 50,
    maxBet: 5000,
  },
];

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }

    // Fetch user data
    fetch('/api/wallet/balance', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(res => res.json())
      .then(data => {
        if (data.error) {
          localStorage.removeItem('token');
          router.push('/login');
        } else {
          setUser({
            ...JSON.parse(localStorage.getItem('user') || '{}'),
            balance: data.balance,
          });
        }
        setLoading(false);
      })
      .catch(() => {
        localStorage.removeItem('token');
        router.push('/login');
      });
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-white text-xl">Yükleniyor...</div>
      </div>
    );
  }

  return (
    <Layout user={user} balance={user?.balance}>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Games Grid */}
        <div className="lg:col-span-3">
          <h2 className="text-2xl font-bold text-white mb-6">🎮 Oyunlar</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {GAMES.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>

          {/* Stats Section */}
          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
              <div className="text-slate-400 text-sm">Toplam Oyun</div>
              <div className="text-2xl font-bold text-white">1.2M+</div>
            </div>
            <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
              <div className="text-slate-400 text-sm">Aktif Oyuncu</div>
              <div className="text-2xl font-bold text-green-400">2,847</div>
            </div>
            <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
              <div className="text-slate-400 text-sm">24s Kazanç</div>
              <div className="text-2xl font-bold text-yellow-400">₺1.5M</div>
            </div>
            <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
              <div className="text-slate-400 text-sm">Jackpot</div>
              <div className="text-2xl font-bold text-red-400">₺500K</div>
            </div>
          </div>
        </div>

        {/* Chat Sidebar */}
        <div className="hidden lg:block">
          <Chat />
        </div>
      </div>
    </Layout>
  );
}
