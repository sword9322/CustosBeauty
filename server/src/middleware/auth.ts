import type { Request, Response, NextFunction } from "express";

export type SessionUser = {
  id: number;
  username: string;
  papel: "admin" | "visualizador";
};

declare module "express-session" {
  interface SessionData {
    user?: SessionUser;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Sessão expirada. Inicie sessão novamente." });
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Sessão expirada. Inicie sessão novamente." });
  }
  if (req.session.user.papel !== "admin") {
    return res.status(403).json({ error: "Sem permissão para esta ação." });
  }
  next();
}
