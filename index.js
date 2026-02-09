const path = require("path");
const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 3001;

// --- Middleware ---
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// --- Database setup (SQLite file stored in server/data) ---
const dataDir = path.join(__dirname, "data");
const fs = require("fs");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, "survey.db");
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS survey_responses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      answers TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
});

// --- API ---
app.get("/health", (req, res) => {
  res.json({ ok: true });
});

// Expect body: { answers: { Q1:"1", Q2:"3", Q3:"5" } }
app.post("/api/submit", (req, res) => {
  try {
    const { answers } = req.body || {};
    if (!answers || typeof answers !== "object") {
      return res.status(400).json({ message: "Invalid payload. Expected { answers: {...} }" });
    }

    const keys = ["Q1", "Q2", "Q3"];
    for (const k of keys) {
      const v = answers[k];
      if (!v || !["1", "2", "3", "4", "5"].includes(String(v))) {
        return res.status(400).json({ message: `Invalid answer for ${k}. Expected "1".."5".` });
      }
    }

    const jsonStr = JSON.stringify({
      Q1: String(answers.Q1),
      Q2: String(answers.Q2),
      Q3: String(answers.Q3),
    });

    db.run(
      `INSERT INTO survey_responses (answers) VALUES (?)`,
      [jsonStr],
      function (err) {
        if (err) {
          console.error(err);
          return res.status(500).json({ message: "Database error." });
        }
        return res.json({ message: "Saved", id: this.lastID, answers: JSON.parse(jsonStr) });
      }
    );
  } catch (e) {
    console.error(e);
    return res.status(500).json({ message: "Server error." });
  }
});

// Simple endpoint to view latest responses (handy for testing)
app.get("/api/responses", (req, res) => {
  db.all(
    `SELECT id, answers, created_at FROM survey_responses ORDER BY id DESC LIMIT 50`,
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ message: "Database error." });
      const formatted = rows.map(r => ({
        id: r.id,
        answers: JSON.parse(r.answers),
        created_at: r.created_at
      }));
      res.json(formatted);
    }
  );
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`SQLite DB: ${dbPath}`);
});
