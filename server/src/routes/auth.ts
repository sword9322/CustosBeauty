import { Router } from "express";
import bcrypt from "bcrypt";
import rateLimit from "express-rate-limit";
import { db } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas tentativas de login. Aguarde alguns minutos." },
});

router.post("/login", loginLimiter, (req, res) => {
  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");

  if (!username || !password) {
    return res.status(400).json({ error: "Indique o utilizador e a palavra-passe." });
  }

  const user = db
    .prepare("SELECT id, username, password_hash, papel FROM utilizadores WHERE username = ?")
    .get(username) as
    | { id: number; username: string; password_hash: string; papel: "admin" | "visualizador" }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Utilizador ou palavra-passe incorretos." });
  }

  db.prepare("UPDATE utilizadores SET ultimo_login = datetime('now') WHERE id = ?").run(user.id);

  req.session.user = {
    id: user.id,
    username: user.username,
    papel: user.papel,
  };

  res.json({
    user: {
      id: user.id,
      username: user.username,
      papel: user.papel,
    },
  });
});

router.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: "Não foi possível terminar a sessão." });
    res.clearCookie("cosmocontrol.sid");
    res.json({ ok: true });
  });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.session.user });
});

export default router;
