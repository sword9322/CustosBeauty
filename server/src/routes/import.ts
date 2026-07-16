import { Router } from "express";
import multer from "multer";
import crypto from "node:crypto";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import {
  parseWorkbook,
  storePendingImport,
  confirmImport,
  clearPendingImport,
  getPendingImport,
} from "../services/excelImport.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.originalname.toLowerCase().endsWith(".xlsx") ||
      file.mimetype.includes("spreadsheet") ||
      file.mimetype.includes("excel");
    if (!ok) return cb(new Error("Apenas ficheiros .xlsx são aceites."));
    cb(null, true);
  },
});

router.post("/analisar", requireAuth, requireAdmin, (req, res) => {
  upload.single("ficheiro")(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : "Falha no envio do ficheiro.",
      });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: "Selecione um ficheiro Excel (.xlsx)." });
      }

      const parsed = await parseWorkbook(req.file.buffer);
      if (parsed.blocks.length === 0) {
        return res.status(400).json({
          error:
            "Não foi possível ler nenhum ano neste ficheiro. Verifique se é o mapa de custos Cosmo Beauty.",
          avisos: parsed.preview.avisos,
        });
      }

      const token = crypto.randomUUID();
      storePendingImport(token, parsed, req.file.originalname);
      res.json({ token, preview: parsed.preview });
    } catch (e) {
      console.error(e);
      res.status(500).json({
        error: "Falha ao ler o Excel. Confirme que o ficheiro não está corrompido.",
      });
    }
  });
});

router.post("/confirmar", requireAuth, requireAdmin, (req, res) => {
  const token = String(req.body?.token || "");
  if (!token || !getPendingImport(token)) {
    return res.status(400).json({
      error: "Pré-visualização expirada ou inválida. Volte a carregar o ficheiro.",
    });
  }

  try {
    const preview = confirmImport(token, req.session.user!.id);
    res.json({ ok: true, preview });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Erro ao importar." });
  }
});

router.post("/cancelar", requireAuth, requireAdmin, (req, res) => {
  const token = String(req.body?.token || "");
  if (token) clearPendingImport(token);
  res.json({ ok: true });
});

export default router;
