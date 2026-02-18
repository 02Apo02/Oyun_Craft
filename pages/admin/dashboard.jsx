import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';

export default function AdminDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState(null);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');

  useEffect(() => {
    const adminToken = localStorage.getItem('adminToken');
    if (!adminToken) {
      // Simple auth check - in production use proper auth
      const password = prompt('Admin şifresi:');
      if (password !== process.env.NEXT_PUBLIC_ADMIN_SECRET) {
        router.push('/');
        return;
      }
      localStorage.setItem('adminToken', 'admin-session');
    }

    fetchData();
  }, [router]);

  const fetchData = async () => {
    try {
      const [statsRes, withdrawalsRes] = await Promise.all([
        fetch('/api/admin/stats', {
          headers: { Authorization: `Bearer ${process.env.ADMIN_SECRET}` },
        }),
        fetch('/api/admin/withdrawals?status=PENDING', {
          headers: { Authorization: `Bearer ${process.env.ADMIN_SECRET}` },
        }),
      ]);

      const statsData = await statsRes.json();
      const withdrawalsData = await withdrawalsRes.json();

      setStats(statsData);
      setWithdrawals(withdrawalsData.withdrawals || []);
      setLoading(false);
    } catch (error) {
      console.error('Fetch error:', error);
      setLoading(false);
    }
  };

  const handleWithdrawal = async (id, action, data = {}) => {
    try {
      const res = await fetch('/api/admin/withdrawals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.ADMIN_SECRET}`,
        },
        body: JSON.stringify({ action, transactionId: id, data }),
      });

      if (res.ok) {
        fetchData(); // Refresh
      }
    } catch (error) {
      console.error('Withdrawal action error:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-white">Yükleniyor...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900">
      {/* Admin Header */}
      <header className="bg-slate-800 border-b border-slate-700 px-6 py-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-white">🔧 Admin Panel</h1>
          <button
            onClick={() => {
              localStorage.removeItem('adminToken');
              router.push('/');
            }}
            className="text-slate-400 hover:text-white"
          >
            Çıkış
          </button>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside className="w-64 bg-slate-800 min-h-screen border-r border-slate-700">
          <nav className="p-4 space-y-2">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: '📊' },
              { id: 'users', label: 'Kullanıcılar', icon: '👥' },
              { id: 'withdrawals', label: 'Çekim Talepleri', icon: '💰' },
              { id: 'chat', label: 'Sohbet Moderasyon', icon: '💬' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full text-left px-4 py-3 rounded-lg flex items-center gap-3 transition-colors ${
                  activeTab === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
                {item.id === 'withdrawals' && withdrawals.length > 0 && (
                  <span className="ml-auto bg-red-500 text-white text-xs px-2 py-1 rounded-full">
                    {withdrawals.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-6">
          {activeTab === 'dashboard' && (
            <div>
              <h2 className="text-xl font-bold text-white mb-6">Dashboard</h2>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
                <StatCard
                  title="Toplam Kullanıcı"
                  value={stats?.stats?.totalUsers || 0}
                  icon="👥"
                />
                <StatCard
                  title="Bugün Kayıt"
                  value={stats?.stats?.newUsersToday || 0}
                  icon="🆕"
                />
                <StatCard
                  title="Bugün Oyun"
                  value={stats?.stats?.totalGamesToday || 0}
                  icon="🎮"
                />
                <StatCard
                  title="Bugün Bahis"
                  value={`₺${(stats?.stats?.totalWageredToday || 0).toLocaleString()}`}
                  icon="💵"
                />
                <StatCard
                  title="Bekleyen Çekim"
                  value={stats?.stats?.pendingWithdrawals || 0}
                  icon="⏳"
                  alert={stats?.stats?.pendingWithdrawals > 0}
                />
                <StatCard
                  title="Çevrimiçi"
                  value={stats?.stats?.onlineUsers || 0}
                  icon="🟢"
                />
              </div>

              {/* Recent Withdrawals */}
              <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-700">
                  <h3 className="text-white font-semibold">Son Çekim Talepleri</h3>
                </div>
                <div className="divide-y divide-slate-700">
                  {stats?.recentTransactions?.map((tx) => (
                    <div key={tx.id} className="px-6 py-4 flex items-center justify-between">
                      <div>
                        <div className="text-white font-medium">{tx.username}</div>
                        <div className="text-slate-400 text-sm">
                          {new Date(tx.createdAt).toLocaleString('tr-TR')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-yellow-400 font-bold">
                          ₺{tx.amount.toLocaleString()}
                        </div>
                        <div className="text-slate-500 text-xs truncate max-w-xs">
                          {tx.toAddress}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'withdrawals' && (
            <div>
              <h2 className="text-xl font-bold text-white mb-6">Çekim Talepleri</h2>

              <div className="space-y-4">
                {withdrawals.map((withdrawal) => (
                  <div
                    key={withdrawal.id}
                    className="bg-slate-800 rounded-xl border border-slate-700 p-6"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <div className="text-white font-bold text-lg">
                          {withdrawal.username}
                        </div>
                        <div className="text-slate-400">
                          {new Date(withdrawal.createdAt).toLocaleString('tr-TR')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-yellow-400">
                          ₺{withdrawal.amount.toLocaleString()}
                        </div>
                        <div className="text-slate-500 text-sm">Fee: ₺{withdrawal.fee}</div>
                      </div>
                    </div>

                    <div className="bg-slate-900/50 rounded-lg p-3 mb-4">
                      <div className="text-slate-400 text-sm">TRC20 Adres:</div>
                      <div className="text-white font-mono text-sm break-all">
                        {withdrawal.toAddress}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const txHash = prompt('İşlem hash (TX ID) girin:');
                          if (txHash) {
                            handleWithdrawal(withdrawal.id, 'approve', { txHash });
                          }
                        }}
                        className="flex-1 bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg transition-colors"
                      >
                        ✅ Onayla
                      </button>
                      <button
                        onClick={() => {
                          const reason = prompt('Reddetme sebebi:');
                          if (reason) {
                            handleWithdrawal(withdrawal.id, 'reject', { reason });
                          }
                        }}
                        className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg transition-colors"
                      >
                        ❌ Reddet
                      </button>
                      <button
                        onClick={() => handleWithdrawal(withdrawal.id, 'manual_review')}
                        className="px-4 bg-yellow-600 hover:bg-yellow-700 text-white py-2 rounded-lg transition-colors"
                      >
                        🕐 Beklet
                      </button>
                    </div>
                  </div>
                ))}

                {withdrawals.length === 0 && (
                  <div className="text-center text-slate-500 py-12">
                    Bekleyen çekim talebi yok
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'users' && <UserManagement />}
          {activeTab === 'chat' && <ChatModeration />}
        </main>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, alert }) {
  return (
    <div className={`bg-slate-800 rounded-xl border p-4 ${alert ? 'border-red-500' : 'border-slate-700'}`}>
      <div className="text-2xl mb-2">{icon}</div>
      <div className="text-slate-400 text-sm">{title}</div>
      <div className={`text-xl font-bold ${alert ? 'text-red-400' : 'text-white'}`}>
        {value}
      </div>
    </div>
  );
}

function UserManagement() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchUsers();
  }, [search]);

  const fetchUsers = async () => {
    try {
      const res = await fetch(`/api/admin/users?search=${search}`, {
        headers: { Authorization: `Bearer ${process.env.ADMIN_SECRET}` },
      });
      const data = await res.json();
      setUsers(data.users || []);
    } catch (error) {
      console.error('Fetch users error:', error);
    }
  };

  const handleAction = async (userId, action, data) => {
    try {
      await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.ADMIN_SECRET}`,
        },
        body: JSON.stringify({ action, userId, data }),
      });
      fetchUsers();
    } catch (error) {
      console.error('Action error:', error);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-white mb-6">Kullanıcı Yönetimi</h2>

      <input
        type="text"
        placeholder="Kullanıcı ara..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-3 text-white mb-6"
      />

      <div className="space-y-2">
        {users.map((user) => (
          <div
            key={user.id}
            className="bg-slate-800 rounded-lg border border-slate-700 p-4 flex items-center justify-between"
          >
            <div>
              <div className="text-white font-medium">
                {user.username}
                {user.isBanned && (
                  <span className="ml-2 text-xs bg-red-500 text-white px-2 py-1 rounded">
                    BANNED
                  </span>
                )}
              </div>
              <div className="text-slate-400 text-sm">
                Bakiye: ₺{user.balance.toLocaleString()}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => {
                  const amount = prompt('Bakiye ekle/çıkar (negatif için -):');
                  if (amount) {
                    handleAction(user.id, 'edit_balance', {
                      amount: parseFloat(amount),
                      reason: 'Admin adjustment',
                    });
                  }
                }}
                className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm"
              >
                💰 Bakiye
              </button>

              {user.isBanned ? (
                <button
                  onClick={() => handleAction(user.id, 'unban', {})}
                  className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white rounded text-sm"
                >
                  🔓 Aç
                </button>
              ) : (
                <button
                  onClick={() => {
                    const reason = prompt('Ban sebebi:');
                    const duration = prompt('Süre (dakika, boş bırak = kalıcı):');
                    if (reason) {
                      handleAction(user.id, 'ban', {
                        reason,
                        duration: duration ? parseInt(duration) : null,
                      });
                    }
                  }}
                  className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-sm"
                >
                  🔒 Ban
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChatModeration() {
  const [violations, setViolations] = useState([]);
  const [bannedWords, setBannedWords] = useState([]);
  const [newWord, setNewWord] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const res = await fetch('/api/admin/chat', {
        headers: { Authorization: `Bearer ${process.env.ADMIN_SECRET}` },
      });
      const data = await res.json();
      setViolations(data.violations || []);
      setBannedWords(data.bannedWords || []);
    } catch (error) {
      console.error('Fetch chat data error:', error);
    }
  };

  const addWord = async () => {
    if (!newWord) return;
    try {
      await fetch('/api/admin/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.ADMIN_SECRET}`,
        },
        body: JSON.stringify({ action: 'add_banned_word', data: { word: newWord } }),
      });
      setNewWord('');
      fetchData();
    } catch (error) {
      console.error('Add word error:', error);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-bold text-white mb-6">Sohbet Moderasyonu</h2>

      {/* Add Banned Word */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 p-6 mb-6">
        <h3 className="text-white font-semibold mb-4">Yasaklı Kelime Ekle</h3>
        <div className="flex gap-2">
          <input
            type="text"
            value={newWord}
            onChange={(e) => setNewWord(e.target.value)}
            placeholder="Kelime girin..."
            className="flex-1 bg-slate-700 border border-slate-600 rounded-lg px-4 py-2 text-white"
          />
          <button
            onClick={addWord}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg"
          >
            Ekle
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {bannedWords.map((word) => (
            <span
              key={word.id}
              className="px-3 py-1 bg-red-500/20 text-red-400 rounded-full text-sm flex items-center gap-2"
            >
              {word.word}
              <button
                onClick={async () => {
                  await fetch('/api/admin/chat', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${process.env.ADMIN_SECRET}`,
                    },
                    body: JSON.stringify({
                      action: 'remove_banned_word',
                      data: { word: word.word },
                    }),
                  });
                  fetchData();
                }}
                className="hover:text-red-300"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Recent Violations */}
      <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-700">
          <h3 className="text-white font-semibold">Son İhlaller</h3>
        </div>
        <div className="divide-y divide-slate-700 max-h-96 overflow-y-auto">
          {violations.map((v, i) => (
            <div key={i} className="px-6 py-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-yellow-400 font-medium">{v.userId}</span>
                <span className="text-slate-500 text-sm">
                  {new Date(v.timestamp).toLocaleString('tr-TR')}
                </span>
              </div>
              <div className="text-slate-300 text-sm mb-2">{v.message}</div>
              <div className="flex gap-2">
                {v.violations.map((viol, j) => (
                  <span
                    key={j}
                    className="text-xs bg-red-500/20 text-red-400 px-2 py-1 rounded"
                  >
                    {viol.word}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
