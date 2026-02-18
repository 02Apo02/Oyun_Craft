import { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

export default function Layout({ children, user, balance }) {
  const router = useRouter();
  const [currentBalance, setCurrentBalance] = useState(balance);

  useEffect(() => {
    if (balance) setCurrentBalance(balance);
  }, [balance]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <Head>
        <title>Game Platform</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
      </Head>

      {/* Header */}
      <header className="bg-slate-800/50 backdrop-blur-md border-b border-slate-700 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link href="/" className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-500">
            🎮 GAMEHUB
          </Link>

          {user ? (
            <div className="flex items-center gap-4">
              <div className="bg-slate-700/50 rounded-lg px-4 py-2 flex items-center gap-2">
                <span className="text-yellow-400">💰</span>
                <span className="text-white font-mono">
                  {currentBalance?.toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-300">{user.username}</span>
                {user.vipLevel > 0 && (
                  <span className="bg-gradient-to-r from-yellow-500 to-orange-500 text-white text-xs px-2 py-1 rounded-full">
                    VIP {user.vipLevel}
                  </span>
                )}
              </div>

              <button
                onClick={handleLogout}
                className="text-slate-400 hover:text-white transition-colors"
              >
                Çıkış
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Link href="/login" className="text-slate-300 hover:text-white px-4 py-2">
                Giriş
              </Link>
              <Link href="/register" className="bg-gradient-to-r from-blue-500 to-purple-600 text-white px-4 py-2 rounded-lg hover:opacity-90">
                Kayıt
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {children}
      </main>

      {/* Bottom Navigation - Mobile */}
      <nav className="fixed bottom-0 left-0 right-0 bg-slate-800/90 backdrop-blur-md border-t border-slate-700 md:hidden">
        <div className="flex justify-around py-3">
          <Link href="/" className="flex flex-col items-center text-slate-400 hover:text-white">
            <span className="text-xl">🎮</span>
            <span className="text-xs">Oyunlar</span>
          </Link>
          <Link href="/wallet" className="flex flex-col items-center text-slate-400 hover:text-white">
            <span className="text-xl">💰</span>
            <span className="text-xs">Cüzdan</span>
          </Link>
          <Link href="/chat" className="flex flex-col items-center text-slate-400 hover:text-white">
            <span className="text-xl">💬</span>
            <span className="text-xs">Sohbet</span>
          </Link>
        </div>
      </nav>

      {/* Mobile padding for bottom nav */}
      <div className="h-20 md:hidden" />
    </div>
  );
}
