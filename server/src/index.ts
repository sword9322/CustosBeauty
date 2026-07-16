import express from "express";
import session from "express-session";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initDb } from "./db/index.js";
import { SqliteSessionStore } from "./db/sessionStore.js";
import authRoutes from "./routes/auth.js";
import importRoutes from "./routes/import.js";
import categoryRoutes from "./routes/categories.js";
import costRoutes from "./routes/costs.js";
import dashboardRoutes from "./routes/dashboard.js";
import exportRoutes from "./routes/export.js";
import vendasRoutes from "./routes/vendas.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT) || 3001;
const sessionSecret = process.env.SESSION_SECRET || "cosmo-beauty-dev-secret-change-me";

initDb();

const app = express();

app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: isProd ? undefined : false,
  })
);
app.use(
  cors({
    origin: isProd ? false : ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use(
  session({
    name: "cosmocontrol.sid",
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: new SqliteSessionStore(),
    cookie: {
      httpOnly: true,
      secure: isProd,
      sameSite: "strict",
      maxAge: 1000 * 60 * 60 * 24 * 14,
    },
  })
);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, app: "CosmoControl", empresa: "Cosmo Beauty" });
});

app.use("/api/auth", authRoutes);
app.use("/api/import", importRoutes);
app.use("/api/categorias", categoryRoutes);
app.use("/api/lancamentos", costRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/export", exportRoutes);
app.use("/api/vendas", vendasRoutes);

const clientDist = path.resolve(__dirname, "../../client/dist");
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (_req, res) => {
  res.sendFile(path.join(clientDist, "index.html"), (err) => {
    if (err) res.status(404).json({ error: "Frontend não compilado. Execute npm run build." });
  });
});

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(err);
    res.status(500).json({ error: err.message || "Erro interno." });
  }
);

app.listen(port, () => {
  console.log(`CosmoControl a correr em http://localhost:${port}`);
});
