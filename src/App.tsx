import React, { useState, useEffect, useMemo } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area 
} from 'recharts';
import { 
  TrendingUp, TrendingDown, Wallet, History, PieChart, Search, 
  ArrowUpRight, ArrowDownRight, LogOut, User, DollarSign, 
  Activity, BarChart3, RefreshCw, AlertCircle, CheckCircle2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utilities ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};

// --- Mock Data for Charts ---
const generateChartData = (basePrice: number) => {
  return Array.from({ length: 20 }, (_, i) => ({
    time: i,
    price: basePrice + (Math.random() - 0.5) * (basePrice * 0.05)
  }));
};

// --- API Service ---
const API_BASE = '/api';

const api = {
  async fetch(endpoint: string, options: RequestInit = {}) {
    const token = localStorage.getItem('token');
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...options.headers,
    };
    const response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
    if (!response.ok) throw new Error('API Error');
    return response.json();
  },
  login: (credentials: any) => api.fetch('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  register: (data: any) => api.fetch('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  getProfile: () => api.fetch('/auth/profile'),
  getPortfolio: () => api.fetch('/portfolio'),
  getHistory: () => api.fetch('/history'),
  getQuote: (symbol: string) => api.fetch(`/market/quote/${symbol}`),
  trade: (data: any) => api.fetch('/trade', { method: 'POST', body: JSON.stringify(data) }),
};

// --- Components ---

const Card = ({ children, className, title, icon: Icon }: { children: React.ReactNode, className?: string, title?: string, icon?: any }) => (
  <div className={cn("bg-white border border-slate-200 rounded-2xl p-6 shadow-sm", className)}>
    {title && (
      <div className="flex items-center gap-2 mb-4">
        {Icon && <Icon className="w-5 h-5 text-indigo-600" />}
        <h3 className="font-semibold text-slate-800">{title}</h3>
      </div>
    )}
    {children}
  </div>
);

const Button = ({ children, className, variant = 'primary', ...props }: any) => {
  const variants = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700",
    secondary: "bg-slate-100 text-slate-900 hover:bg-slate-200",
    danger: "bg-rose-500 text-white hover:bg-rose-600",
    outline: "border border-slate-200 text-slate-600 hover:bg-slate-50"
  };
  return (
    <button 
      className={cn("px-4 py-2 rounded-xl font-medium transition-all active:scale-95 disabled:opacity-50", variants[variant as keyof typeof variants], className)}
      {...props}
    >
      {children}
    </button>
  );
};

const Input = ({ className, ...props }: any) => (
  <input 
    className={cn("w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all", className)}
    {...props}
  />
);

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [view, setView] = useState<'dashboard' | 'trade' | 'history' | 'auth'>('auth');
  const [loading, setLoading] = useState(true);
  const [portfolio, setPortfolio] = useState<any>({ positions: [], balance: 0 });
  const [history, setHistory] = useState<any[]>([]);
  const [searchSymbol, setSearchSymbol] = useState('');
  const [quote, setQuote] = useState<any>(null);
  const [tradeAmount, setTradeAmount] = useState(1);
  const [notification, setNotification] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (token) {
      loadAppData();
      setView('dashboard');
    } else {
      setLoading(false);
    }
  }, [token]);

  const loadAppData = async () => {
    try {
      const [profile, port, hist] = await Promise.all([
        api.getProfile(),
        api.getPortfolio(),
        api.getHistory()
      ]);
      setUser(profile);
      setPortfolio(port);
      setHistory(hist);
    } catch (err) {
      handleLogout();
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setView('auth');
  };

  const handleTrade = async (type: 'BUY' | 'SELL') => {
    if (!quote) return;
    try {
      const res = await api.trade({
        symbol: quote.symbol,
        type,
        quantity: tradeAmount,
        price: quote.price
      });
      setNotification({ message: `Successfully ${type === 'BUY' ? 'bought' : 'sold'} ${tradeAmount} shares of ${quote.symbol}`, type: 'success' });
      loadAppData();
    } catch (err: any) {
      setNotification({ message: err.message || "Trade failed", type: 'error' });
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchSymbol) return;
    try {
      const data = await api.getQuote(searchSymbol);
      setQuote(data);
    } catch (err) {
      setNotification({ message: "Symbol not found", type: 'error' });
    }
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
    </div>
  );

  if (view === 'auth') return <AuthPage onLogin={(t, u) => { setToken(t); setUser(u); localStorage.setItem('token', t); }} />;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-bottom border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('dashboard')}>
              <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white">
                <TrendingUp className="w-6 h-6" />
              </div>
              <span className="text-xl font-bold tracking-tight text-slate-900">PaperTrade</span>
            </div>

            <div className="hidden md:flex items-center gap-8">
              <NavLink active={view === 'dashboard'} onClick={() => setView('dashboard')} icon={BarChart3}>Dashboard</NavLink>
              <NavLink active={view === 'trade'} onClick={() => setView('trade')} icon={Activity}>Trade</NavLink>
              <NavLink active={view === 'history'} onClick={() => setView('history')} icon={History}>History</NavLink>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-xs text-slate-500 font-medium uppercase tracking-wider">Balance</span>
                <span className="text-sm font-bold text-indigo-600">{formatCurrency(portfolio.balance)}</span>
              </div>
              <button 
                onClick={handleLogout}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <AnimatePresence mode="wait">
          {notification && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className={cn(
                "mb-6 p-4 rounded-2xl flex items-center gap-3 border",
                notification.type === 'success' ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"
              )}
            >
              {notification.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
              <span className="font-medium">{notification.message}</span>
              <button onClick={() => setNotification(null)} className="ml-auto opacity-50 hover:opacity-100">✕</button>
            </motion.div>
          )}

          {view === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Portfolio Overview</h1>
                  <p className="text-slate-500">Track your virtual investments and performance.</p>
                </div>
                <div className="flex gap-4">
                  <StatCard label="Total Value" value={formatCurrency(portfolio.balance + portfolio.positions.reduce((acc: number, p: any) => acc + (p.quantity * p.average_price), 0))} icon={Wallet} />
                  <StatCard label="Cash" value={formatCurrency(portfolio.balance)} icon={DollarSign} />
                </div>
              </header>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <Card className="lg:col-span-2" title="Performance" icon={Activity}>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={generateChartData(100000)}>
                        <defs>
                          <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.1}/>
                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="time" hide />
                        <YAxis hide domain={['auto', 'auto']} />
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                          formatter={(value: number) => [formatCurrency(value), 'Value']}
                        />
                        <Area type="monotone" dataKey="price" stroke="#4f46e5" strokeWidth={2} fillOpacity={1} fill="url(#colorPrice)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card title="Asset Allocation" icon={PieChart}>
                  <div className="space-y-4">
                    {portfolio.positions.length > 0 ? (
                      portfolio.positions.map((p: any) => (
                        <div key={p.symbol} className="flex items-center justify-between p-3 rounded-xl bg-slate-50">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-white border border-slate-200 rounded-lg flex items-center justify-center font-bold text-slate-700">
                              {p.symbol[0]}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{p.symbol}</div>
                              <div className="text-xs text-slate-500">{p.quantity} Shares</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-slate-900">{formatCurrency(p.quantity * p.average_price)}</div>
                            <div className="text-xs text-emerald-600 font-medium">+2.4%</div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-12 text-slate-400 italic">No positions yet. Start trading!</div>
                    )}
                  </div>
                </Card>
              </div>

              <Card title="Current Positions" icon={BarChart3}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">Symbol</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">Qty</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">Avg Price</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">Market Value</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">P&L</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {portfolio.positions.map((p: any) => (
                        <tr key={p.symbol} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 font-bold text-slate-900">{p.symbol}</td>
                          <td className="py-4 text-slate-600">{p.quantity}</td>
                          <td className="py-4 text-slate-600">{formatCurrency(p.average_price)}</td>
                          <td className="py-4 font-semibold text-slate-900">{formatCurrency(p.quantity * p.average_price)}</td>
                          <td className="py-4">
                            <span className="flex items-center gap-1 text-emerald-600 font-medium">
                              <ArrowUpRight className="w-4 h-4" />
                              {formatCurrency(p.quantity * 5.2)}
                            </span>
                          </td>
                          <td className="py-4 text-right">
                            <Button variant="outline" size="sm" onClick={() => { setView('trade'); setSearchSymbol(p.symbol); }}>Trade</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </motion.div>
          )}

          {view === 'trade' && (
            <motion.div 
              key="trade"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="max-w-4xl mx-auto space-y-8"
            >
              <Card title="Market Execution" icon={Activity}>
                <form onSubmit={handleSearch} className="flex gap-4 mb-8">
                  <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <Input 
                      placeholder="Search symbol (e.g. AAPL, TSLA, BTC)" 
                      className="pl-12"
                      value={searchSymbol}
                      onChange={(e: any) => setSearchSymbol(e.target.value.toUpperCase())}
                    />
                  </div>
                  <Button type="submit">Search</Button>
                </form>

                {quote ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-6">
                      <div className="flex items-end gap-4">
                        <h2 className="text-5xl font-black text-slate-900">{quote.symbol}</h2>
                        <div className={cn(
                          "flex items-center gap-1 px-3 py-1 rounded-full text-sm font-bold mb-2",
                          quote.change >= 0 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                        )}>
                          {quote.change >= 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                          {quote.changePercent}%
                        </div>
                      </div>
                      <div className="text-4xl font-bold text-slate-800">{formatCurrency(quote.price)}</div>
                      
                      <div className="h-[200px] w-full bg-slate-50 rounded-2xl p-4">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={generateChartData(quote.price)}>
                            <Line type="monotone" dataKey="price" stroke="#4f46e5" strokeWidth={3} dot={false} />
                            <YAxis hide domain={['auto', 'auto']} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-6 space-y-6">
                      <div className="space-y-2">
                        <label className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Quantity</label>
                        <Input 
                          type="number" 
                          min="1" 
                          value={tradeAmount} 
                          onChange={(e: any) => setTradeAmount(parseInt(e.target.value))}
                        />
                      </div>

                      <div className="space-y-3 border-t border-slate-200 pt-6">
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Estimated Total</span>
                          <span className="font-bold text-slate-900">{formatCurrency(tradeAmount * quote.price)}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-500">Commission (0.1%)</span>
                          <span className="font-bold text-slate-900">{formatCurrency(Math.max(1, tradeAmount * quote.price * 0.001))}</span>
                        </div>
                        <div className="flex justify-between text-lg border-t border-slate-200 pt-3">
                          <span className="font-bold text-slate-900">Total Cost</span>
                          <span className="font-black text-indigo-600">{formatCurrency((tradeAmount * quote.price) + Math.max(1, tradeAmount * quote.price * 0.001))}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 pt-4">
                        <Button className="bg-emerald-600 hover:bg-emerald-700 h-14 text-lg" onClick={() => handleTrade('BUY')}>Buy {quote.symbol}</Button>
                        <Button variant="danger" className="h-14 text-lg" onClick={() => handleTrade('SELL')}>Sell {quote.symbol}</Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-20 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                    <Search className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <p className="text-slate-400 font-medium">Search for a stock or crypto symbol to start trading.</p>
                  </div>
                )}
              </Card>
            </motion.div>
          )}

          {view === 'history' && (
            <motion.div 
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8"
            >
              <Card title="Transaction History" icon={History}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">Date</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">Symbol</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider">Type</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider text-right">Qty</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider text-right">Price</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider text-right">Commission</th>
                        <th className="py-4 font-semibold text-slate-500 text-sm uppercase tracking-wider text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((h: any) => (
                        <tr key={h.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 text-slate-500 text-sm">{new Date(h.created_at).toLocaleString()}</td>
                          <td className="py-4 font-bold text-slate-900">{h.symbol}</td>
                          <td className="py-4">
                            <span className={cn(
                              "px-2 py-1 rounded-lg text-xs font-bold uppercase",
                              h.type === 'BUY' ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                            )}>
                              {h.type}
                            </span>
                          </td>
                          <td className="py-4 text-right text-slate-600">{h.quantity}</td>
                          <td className="py-4 text-right text-slate-600">{formatCurrency(h.price)}</td>
                          <td className="py-4 text-right text-slate-400 text-xs">{formatCurrency(h.commission)}</td>
                          <td className="py-4 text-right font-bold text-slate-900">
                            {formatCurrency(h.quantity * h.price + (h.type === 'BUY' ? h.commission : -h.commission))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function NavLink({ children, active, onClick, icon: Icon }: any) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-medium",
        active ? "bg-indigo-50 text-indigo-600" : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
      )}
    >
      <Icon className="w-4 h-4" />
      {children}
    </button>
  );
}

function StatCard({ label, value, icon: Icon }: any) {
  return (
    <div className="bg-white px-6 py-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
      <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">{label}</div>
        <div className="text-lg font-bold text-slate-900">{value}</div>
      </div>
    </div>
  );
}

function AuthPage({ onLogin }: { onLogin: (token: string, user: any) => void }) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (isLogin) {
        const res = await api.login({ email, password });
        onLogin(res.token, res.user);
      } else {
        await api.register({ email, password });
        setIsLogin(true);
        alert("Registration successful! Please login.");
      }
    } catch (err) {
      setError("Invalid email or password");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full"
      >
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white mx-auto mb-4 shadow-lg shadow-indigo-200">
            <TrendingUp className="w-10 h-10" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">PaperTrade</h1>
          <p className="text-slate-500">Master the markets, risk-free.</p>
        </div>

        <Card className="shadow-xl shadow-slate-200/50">
          <form onSubmit={handleSubmit} className="space-y-6">
            {error && <div className="p-3 bg-rose-50 text-rose-600 text-sm rounded-xl border border-rose-100 font-medium">{error}</div>}
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Email Address</label>
              <Input type="email" required value={email} onChange={(e: any) => setEmail(e.target.value)} placeholder="name@example.com" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Password</label>
              <Input type="password" required value={password} onChange={(e: any) => setPassword(e.target.value)} placeholder="••••••••" />
            </div>
            <Button type="submit" className="w-full h-12 text-lg">
              {isLogin ? "Sign In" : "Create Account"}
            </Button>
          </form>
          
          <div className="mt-6 text-center">
            <button 
              onClick={() => setIsLogin(!isLogin)}
              className="text-sm text-indigo-600 font-semibold hover:underline"
            >
              {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </div>
        </Card>

        <div className="mt-8 text-center text-xs text-slate-400 font-medium uppercase tracking-widest">
          Starting Balance: $100,000.00
        </div>
      </motion.div>
    </div>
  );
}
