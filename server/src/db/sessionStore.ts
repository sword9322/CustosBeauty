import session from "express-session";
import { db } from "./index.js";

type SessionData = session.SessionData;

export class SqliteSessionStore extends session.Store {
  get(sid: string, callback: (err: unknown, session?: SessionData | null) => void) {
    try {
      const row = db
        .prepare("SELECT sess, expired FROM sessoes WHERE sid = ?")
        .get(sid) as { sess: string; expired: number } | undefined;
      if (!row) return callback(null, null);
      if (row.expired < Date.now()) {
        db.prepare("DELETE FROM sessoes WHERE sid = ?").run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.sess) as SessionData);
    } catch (err) {
      callback(err);
    }
  }

  set(sid: string, sess: SessionData, callback?: (err?: unknown) => void) {
    try {
      const maxAge = sess.cookie?.maxAge ?? 1000 * 60 * 60 * 24 * 14;
      const expired = Date.now() + maxAge;
      db.prepare(
        `INSERT INTO sessoes (sid, sess, expired) VALUES (?, ?, ?)
         ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expired = excluded.expired`
      ).run(sid, JSON.stringify(sess), expired);
      callback?.();
    } catch (err) {
      callback?.(err);
    }
  }

  destroy(sid: string, callback?: (err?: unknown) => void) {
    try {
      db.prepare("DELETE FROM sessoes WHERE sid = ?").run(sid);
      callback?.();
    } catch (err) {
      callback?.(err);
    }
  }

  touch(sid: string, sess: SessionData, callback?: (err?: unknown) => void) {
    this.set(sid, sess, callback);
  }
}
