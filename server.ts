import express from "express";
import { createServer as createViteServer } from "vite";
import sqlite3 from "better-sqlite3";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new sqlite3("trading.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password_hash TEXT,
    balance REAL DEFAULT 100000.0
  );

  CREATE TABLE IF NOT EXISTS positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    symbol TEXT,
    quantity INTEGER,
    average_price REAL,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    symbol TEXT,
    type TEXT, -- 'BUY' or 'SELL'
    order_type TEXT, -- 'MARKET', 'LIMIT'
    quantity INTEGER,
    price REAL,
    status TEXT, -- 'PENDING', 'FILLED', 'CANCELLED'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    symbol TEXT,
    type TEXT,
    quantity INTEGER,
    price REAL,
    commission REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || "paper-trading-secret";

app.use(cors());
app.use(express.json());

// Middleware for Auth
const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// --- Auth Routes ---
app.post("/api/auth/register", async (req, res) => {
  const { email, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const info = db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)").run(email, hashedPassword);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (error) {
    res.status(400).json({ error: "User already exists or invalid data" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user: any = db.prepare("SELECT * FROM users WHERE email = ?").get(email);

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET);
  res.json({ token, user: { id: user.id, email: user.email, balance: user.balance } });
});

app.get("/api/auth/profile", authenticateToken, (req: any, res) => {
  const user: any = db.prepare("SELECT id, email, balance FROM users WHERE id = ?").get(req.user.id);
  res.json(user);
});

// --- Trading Routes ---
app.get("/api/portfolio", authenticateToken, (req: any, res) => {
  const positions = db.prepare("SELECT * FROM positions WHERE user_id = ? AND quantity > 0").all(req.user.id);
  const user: any = db.prepare("SELECT balance FROM users WHERE id = ?").get(req.user.id);
  res.json({ positions, balance: user.balance });
});

app.get("/api/history", authenticateToken, (req: any, res) => {
  const transactions = db.prepare("SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC").all(req.user.id);
  res.json(transactions);
});

app.post("/api/trade", authenticateToken, async (req: any, res) => {
  const { symbol, type, quantity, price } = req.body; // type: 'BUY' or 'SELL'
  const userId = req.user.id;
  const totalCost = quantity * price;
  const commission = Math.max(1, totalCost * 0.001); // 0.1% min $1

  const user: any = db.prepare("SELECT balance FROM users WHERE id = ?").get(userId);

  if (type === 'BUY') {
    if (user.balance < (totalCost + commission)) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    // Update balance
    db.prepare("UPDATE users SET balance = balance - ? WHERE id = ?").run(totalCost + commission, userId);

    // Update positions
    const existingPosition: any = db.prepare("SELECT * FROM positions WHERE user_id = ? AND symbol = ?").get(userId, symbol);
    if (existingPosition) {
      const newQuantity = existingPosition.quantity + quantity;
      const newAvgPrice = ((existingPosition.quantity * existingPosition.average_price) + totalCost) / newQuantity;
      db.prepare("UPDATE positions SET quantity = ?, average_price = ? WHERE id = ?").run(newQuantity, newAvgPrice, existingPosition.id);
    } else {
      db.prepare("INSERT INTO positions (user_id, symbol, quantity, average_price) VALUES (?, ?, ?, ?)").run(userId, symbol, quantity, price);
    }
  } else if (type === 'SELL') {
    const existingPosition: any = db.prepare("SELECT * FROM positions WHERE user_id = ? AND symbol = ?").get(userId, symbol);
    if (!existingPosition || existingPosition.quantity < quantity) {
      return res.status(400).json({ error: "Insufficient shares" });
    }

    // Update balance
    db.prepare("UPDATE users SET balance = balance + ? WHERE id = ?").run(totalCost - commission, userId);

    // Update positions
    const newQuantity = existingPosition.quantity - quantity;
    if (newQuantity === 0) {
      db.prepare("DELETE FROM positions WHERE id = ?").run(existingPosition.id);
    } else {
      db.prepare("UPDATE positions SET quantity = ? WHERE id = ?").run(newQuantity, existingPosition.id);
    }
  }

  // Record transaction
  db.prepare("INSERT INTO transactions (user_id, symbol, type, quantity, price, commission) VALUES (?, ?, ?, ?, ?, ?)").run(userId, symbol, type, quantity, price, commission);

  res.json({ success: true, balance: db.prepare("SELECT balance FROM users WHERE id = ?").get(userId).balance });
});

// --- Market Data Proxy ---
// In a real app, we'd call Alpha Vantage or Finnhub.
// For this demo, we'll use a simple mock that returns semi-random data if no API key is present.
app.get("/api/market/quote/:symbol", async (req, res) => {
  const symbol = req.params.symbol.toUpperCase();
  
  // Mock data for demo
  const basePrices: Record<string, number> = {
    "AAPL": 180.50,
    "MSFT": 410.20,
    "GOOGL": 145.30,
    "AMZN": 175.10,
    "TSLA": 190.40,
    "NVDA": 800.20,
    "BTC": 65000,
    "ETH": 3500
  };

  const base = basePrices[symbol] || 100.00;
  const change = (Math.random() - 0.5) * (base * 0.02);
  const price = base + change;

  res.json({
    symbol,
    price: parseFloat(price.toFixed(2)),
    change: parseFloat(change.toFixed(2)),
    changePercent: parseFloat(((change / base) * 100).toFixed(2)),
    timestamp: new Date().toISOString()
  });
});

// Vite middleware for development
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
