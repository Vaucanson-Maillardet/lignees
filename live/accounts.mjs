import { DatabaseSync } from "node:sqlite";
import {
  createHash,
  randomBytes,
  scrypt,
  timingSafeEqual,
  createDecipheriv,
  createCipheriv,
} from "node:crypto";
import { promisify } from "node:util";
import {
  readFile,
  writeFile,
  rename,
  copyFile,
  appendFile,
} from "node:fs/promises";
import { applyAgentEdit, applyVerdict } from "./family-edit.mjs";
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
const token = () => randomBytes(32).toString("base64url");
const hash = (v) => createHash("sha256").update(v).digest("base64url");
const derive = promisify(scrypt);
function unseal(key, box, iv, aad) {
  const raw = Buffer.from(box, "base64"),
    d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(raw.subarray(-16));
  return Buffer.concat([d.update(raw.subarray(0, -16)), d.final()]);
}
function seal(key, value, aad) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad));
  return {
    iv: iv.toString("base64"),
    box: Buffer.concat([c.update(value), c.final(), c.getAuthTag()]).toString(
      "base64",
    ),
  };
}
export function localAccounts(dir, file, preview = false) {
  const db = new DatabaseSync(join(dir, "comptes.sqlite"));
  db.exec(`PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE,salt TEXT,digest TEXT,subject TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS claims(id INTEGER PRIMARY KEY,uid INTEGER,person INTEGER,proof TEXT,state TEXT DEFAULT 'pending',created INTEGER);
 CREATE UNIQUE INDEX IF NOT EXISTS pending ON claims(uid) WHERE state='pending';
 CREATE UNIQUE INDEX IF NOT EXISTS attached ON claims(person) WHERE state='approved';
 CREATE UNIQUE INDEX IF NOT EXISTS oneperson ON claims(uid) WHERE state='approved';`);
  const q = (s) => db.prepare(s);
  const sessions = new Map(),
    oauth = new Map(),
    attempts = new Map();
  let busy = false;
  const readKey = () => readFile(join(dir, "Acces-Lignees.cle"));
  // Local agent token for the stdio MCP · stays in the private folder.
  const agentFile = join(dir, "agent.jeton");
  let agentToken;
  try {
    agentToken = readFileSync(agentFile, "utf8").trim();
  } catch {
    agentToken = token();
    writeFileSync(agentFile, agentToken, { mode: 0o600, flag: "wx" });
  }
  let editing = false;
  async function openFamily() {
    const raw = await readFile(file, "utf8");
    const { count, links, box, iv } = JSON.parse(raw);
    const rows = JSON.parse(
      unseal(await readKey(), box, iv, JSON.stringify([count, links])).toString(),
    );
    return { rows, links, rev: hash(raw) };
  }
  async function saveFamily(rows, links) {
    const count = rows.length,
      body = JSON.stringify({
        count,
        links,
        ...seal(await readKey(), JSON.stringify(rows), JSON.stringify([count, links])),
      });
    // Keep the previous sealed version, then replace atomically.
    await copyFile(file, file + ".precedent").catch(() => {});
    await writeFile(file + ".tmp", body, { mode: 0o600 });
    await rename(file + ".tmp", file);
    return hash(body);
  }
  const google = async () => {
    const cfg = await readFile(join(dir, "google.json"), "utf8")
      .then(JSON.parse)
      .catch(() => ({}));
    const id = process.env.LIGNEES_GOOGLE_CLIENT_ID || cfg.web?.client_id,
      secret =
        process.env.LIGNEES_GOOGLE_CLIENT_SECRET || cfg.web?.client_secret;
    return id && secret ? { client_id: id, client_secret: secret } : null;
  };
  const cleanup = setInterval(() => {
    for (const m of [sessions, oauth, attempts])
      for (const [k, v] of m) if (v.until < Date.now()) m.delete(k);
  }, 60000).unref();
  async function handle(req, res, send, url, host) {
    const action = url.pathname.split("/").at(-1),
      origin = "http://" + host,
      redirect_uri = origin + "/api/account/callback";
    const cookie = (k) =>
      req.headers.cookie
        ?.split(/; */)
        .find((v) => v.startsWith(k + "="))
        ?.slice(k.length + 1) || "";
    const set = (name, v, age) =>
      name +
      "=" +
      v +
      "; HttpOnly; SameSite=Lax; Path=/api/account; Max-Age=" +
      age;
    const sid = hash(cookie("lignees")),
      session = sessions.get(sid);
    const user =
      session?.until > Date.now()
        ? q("SELECT id,name,subject FROM users WHERE id=?").get(session.id)
        : null;
    const owner = user?.name === "victor";
    const agentHeader = req.headers["x-lignees-agent"];
    const agent =
      typeof agentHeader === "string" &&
      agentHeader.length === agentToken.length &&
      ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress) &&
      timingSafeEqual(Buffer.from(agentHeader), Buffer.from(agentToken));
    const ok = (v = {}) => send(200, JSON.stringify(v)),
      fail = (msg = "Accès refusé", code = 403) =>
        send(code, JSON.stringify({ error: msg }));
    const sign = (u) => {
      sessions.delete(sid);
      const s = token();
      sessions.set(hash(s), { id: u.id, until: Date.now() + 8 * 3600000 });
      res.setHeader("Set-Cookie", [
        set("lignees", s, 28800),
        set("oauth", "", 0),
      ]);
    };
    const cfg = await google();
    if (req.method === "GET" && action === "callback") {
      const state = url.searchParams.get("state"),
        flow = oauth.get(state);
      if (
        !cfg ||
        !flow ||
        flow.until < Date.now() ||
        flow.bind !== hash(cookie("oauth"))
      )
        return fail("Connexion Google expirée");
      oauth.delete(state);
      try {
        const r = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          body: new URLSearchParams({
            ...cfg,
            code: url.searchParams.get("code"),
            code_verifier: flow.verifier,
            redirect_uri,
            grant_type: "authorization_code",
          }),
          signal: AbortSignal.timeout(10000),
        });
        const { access_token } = await r.json();
        if (!r.ok || !access_token) throw Error();
        const info = await fetch(
          "https://openidconnect.googleapis.com/v1/userinfo",
          {
            headers: { Authorization: "Bearer " + access_token },
            signal: AbortSignal.timeout(10000),
          },
        );
        const { sub, email_verified } = await info.json();
        if (!info.ok || !sub || email_verified !== true) throw Error();
        let u = q("SELECT * FROM users WHERE subject=?").get(sub);
        if (flow.link) {
          if (!owner || flow.link !== sid || (u && u.id !== user.id))
            return fail("Compte Google déjà utilisé ou session expirée.");
          q("UPDATE users SET subject=? WHERE id=?").run(sub, user.id);
          u = user;
        }
        if (!u) {
          const name = "google-" + token().slice(0, 12);
          q("INSERT INTO users(name,subject) VALUES(?,?)").run(name, sub);
          u = q("SELECT * FROM users WHERE subject=?").get(sub);
        }
        sign(u);
        res.writeHead(303, { Location: "/#famille" });
        return res.end();
      } catch {
        return fail("Connexion Google non validée");
      }
    }
    const localPreview = preview && req.socket.remoteAddress === "127.0.0.1" &&
      req.headers["sec-fetch-site"] === "same-origin" && req.headers["x-lignees-reader"] === "1";
    if (req.method === "GET" && action === "session")
      return ok({
        localPreview,
        name: user?.name,
        owner: !!owner,
        google: !!cfg,
        external: !!user?.subject,
        until: user ? session.until : 0,
        setup: !q("SELECT 1 FROM users WHERE name='victor'").get(),
      });
    if (req.method === "GET" && action === "private" && (owner || localPreview)) {
      const { count, links, box, iv } = JSON.parse(
        await readFile(file, "utf8"),
      );
      const rows = unseal(
        await readKey(),
        box,
        iv,
        JSON.stringify([count, links]),
      );
      return ok(JSON.parse(rows.toString()));
    }
    if (req.method === "GET" && action === "family") {
      if (!owner && !agent) return fail();
      const state = await openFamily();
      return ok({ rows: state.rows, links: state.links, rev: state.rev });
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      req.headers["content-type"] !== "application/json"
    )
      return fail();
    let raw = "",
      b;
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 3000000) return fail("Pièce trop volumineuse", 413);
    }
    try {
      b = JSON.parse(raw);
      if (!b || typeof b !== "object") throw Error();
    } catch {
      return fail("Requête invalide", 400);
    }
    if (action === "logout") {
      sessions.delete(sid);
      res.setHeader("Set-Cookie", set("lignees", "", 0));
      return ok();
    }
    if (action === "google" && cfg) {
      const bind = token(),
        state = token(),
        verifier = token();
      if (owner && (!b.link || user.subject)) return fail();
      oauth.set(state, {
        link: owner ? sid : null,
        bind: hash(bind),
        verifier,
        until: Date.now() + 300000,
      });
      res.setHeader("Set-Cookie", set("oauth", bind, 300));
      return ok({
        url:
          "https://accounts.google.com/o/oauth2/v2/auth?" +
          new URLSearchParams({
            client_id: cfg.client_id,
            redirect_uri,
            response_type: "code",
            scope: "openid email",
            state,
            code_challenge: hash(verifier),
            code_challenge_method: "S256",
            prompt: "select_account",
          }),
      });
    }
    if (["register", "login", "password", "recover"].includes(action)) {
      const name =
        action === "password"
          ? user?.name
          : String(b.name || "")
              .trim()
              .toLowerCase();
      if (
        !name ||
        !/^[a-z0-9._-]{3,48}$/.test(name) ||
        name.startsWith("google-") ||
        (user?.subject && !owner)
      )
        return fail("Identifiant invalide");
      const rate = attempts.get(name);
      if ((rate?.count >= 6 && rate.until > Date.now()) || busy)
        return fail("Réessayez dans un instant", 429);
      attempts.set(name, {
        until: Date.now() + 60000,
        count: (rate?.until > Date.now() ? rate.count : 0) + 1,
      });
      const old = q("SELECT * FROM users WHERE name=?").get(name);
      const secret = b.password;
      if (
        typeof secret !== "string" ||
        secret.length < 12 ||
        secret.length > 256
      )
        return fail("Mot de passe de 12 à 256 caractères requis.");
      busy = true;
      try {
        const kdf = (p, s) =>
          derive(p, s, 32, { N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 });
        if (
          action === "recover" ||
          (action === "register" && name === "victor")
        ) {
          if (
            name !== "victor" ||
            typeof b.key !== "string" ||
            b.key.length !== 44 ||
            !timingSafeEqual(
              Buffer.from(hash(Buffer.from(b.key, "base64"))),
              Buffer.from(hash(await readKey())),
            )
          )
            return fail("Clé propriétaire requise ou incorrecte.");
        }
        if (action === "login" || action === "password") {
          const pass = action === "password" ? b.current : secret;
          if (typeof pass !== "string" || pass.length > 256) return fail();
          const d = await kdf(pass, old?.salt || token());
          if (
            !old?.digest ||
            !timingSafeEqual(d, Buffer.from(old.digest, "base64"))
          )
            return fail("Identifiant ou mot de passe incorrect.");
        }
        if (action !== "login") {
          const salt = token(),
            digest = (await kdf(secret, salt)).toString("base64");
          if (action === "register") {
            if (old) return fail("Identifiant indisponible");
            q("INSERT INTO users(name,salt,digest) VALUES(?,?,?)").run(
              name,
              salt,
              digest,
            );
          } else {
            if (!old) return fail();
            q("UPDATE users SET salt=?,digest=? WHERE id=?").run(
              salt,
              digest,
              old.id,
            );
            if (action === "recover")
              q("UPDATE users SET subject=NULL WHERE id=?").run(old.id);
            for (const [k, v] of sessions)
              if (v.id === old.id) sessions.delete(k);
          }
        }
        attempts.delete(name);
        sign(q("SELECT id FROM users WHERE name=?").get(name));
        return ok();
      } finally {
        busy = false;
      }
    }
    // Writes follow docs/saisie.md: only a local agent writes, with a typed
    // source. Testimonies go in at once, other sources wait for the owner,
    // who only confirms or dismisses. No human session types data in.
    const journal = (entry) =>
      appendFile(
        file + ".journal",
        JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n",
        { mode: 0o600 },
      );
    const write = async (apply, entry) => {
      if (editing) return fail("Modification en cours, réessayez.", 429);
      editing = true;
      try {
        const state = await openFamily();
        if (b.rev !== state.rev)
          return fail("L’arbre a changé entre-temps. Rechargez la fiche.", 409);
        let next;
        try {
          next = apply(state);
        } catch (e) {
          return fail(e.message, 400);
        }
        const rev = await saveFamily(next.rows, next.links);
        const extra = {
          ...(next.source
            ? {
                source: next.source.label,
                fiabilite: next.source.level,
                mode: next.testimony ? "témoignage" : "proposition",
              }
            : {}),
          ...(next.warnings?.length ? { avertissements: next.warnings } : {}),
        };
        await journal({ ...entry, ...extra, index: next.index });
        return ok({
          rev,
          index: next.index,
          count: next.rows.length,
          ...(next.testimony ? { temoignage: true } : {}),
          ...(next.warnings?.length ? { warnings: next.warnings } : {}),
        });
      } finally {
        editing = false;
      }
    };
    if (action === "edit") {
      if (!agent)
        return fail("Seul un agent local peut proposer une modification.");
      const name =
        String(req.headers["x-lignees-agent-name"] || "agent").slice(0, 60);
      return write(
        (state) => applyAgentEdit(state, b.change, Date.now(), name),
        {
          by: "agent",
          agent: name,
          tool: String(b.tool || b.change?.op || "").slice(0, 60),
        },
      );
    }
    if (action === "verdict") {
      if (!owner || agent)
        return fail("Seul le propriétaire confirme ou écarte une proposition.");
      return write((state) => applyVerdict(state, b), {
        by: "proprietaire",
        decision: b.decision === "confirm" ? "confirmer" : "écarter",
        proposal: String(b.proposal || "").slice(0, 40),
      });
    }
    if (!user) return fail();
    if (action === "unlink" && owner) {
      q("UPDATE users SET subject=NULL WHERE id=?").run(user.id);
      for (const [k, v] of sessions)
        if (v.id === user.id && k !== sid) sessions.delete(k);
      return ok();
    }
    if (action === "list") {
      const list = q(
        "SELECT c.id,c.uid,c.created,c.state,c.person,u.name FROM claims c JOIN users u ON u.id=c.uid WHERE ? OR c.uid=? ORDER BY c.id DESC LIMIT 100",
      ).all(+owner, user.id);
      return ok(list);
    }
    if (action === "submit" && !owner) {
      const text = String(b.text || "").trim(),
        attachment = b.attachment || "";
      if (
        text.length < 10 ||
        text.length > 3000 ||
        typeof attachment !== "string" ||
        attachment.length > 2800000
      )
        return fail(
          "Indiquez le lien familial et sa source (10 à 3 000 caractères).",
        );
      if (
        attachment &&
        !/^data:(image\/(png|jpeg)|application\/pdf);base64,[a-zA-Z0-9+/]+=*$/.test(
          attachment,
        )
      )
        return fail("Format refusé.");
      const proof = seal(
        await readKey(),
        JSON.stringify({ text, attachment }),
        "claim-" + user.id,
      );
      if (
        q(
          "SELECT 1 FROM claims WHERE uid=? AND state IN ('pending','approved')",
        ).get(user.id)
      )
        return fail("Demande déjà en cours ou validée.");
      q("INSERT INTO claims(uid,proof,created) VALUES(?,?,?)").run(
        user.id,
        JSON.stringify(proof),
        Date.now(),
      );
      return ok();
    }
    if (action === "proof" && owner) {
      const c = q("SELECT * FROM claims WHERE id=? AND state='pending'").get(
        b.id,
      );
      if (!c) return fail();
      const { box, iv } = JSON.parse(c.proof);
      return ok(
        JSON.parse(
          unseal(await readKey(), box, iv, "claim-" + c.uid).toString(),
        ),
      );
    }
    if (action === "withdraw" && !owner) {
      q("DELETE FROM claims WHERE uid=? AND state='pending'").run(user.id);
      return ok();
    }
    if (action === "review" && owner) {
      if (!["approved", "rejected", "revoked"].includes(b.state)) return fail();
      const n = JSON.parse(await readFile(file, "utf8")).count;
      const person = b.state === "approved" ? b.person : null;
      if (
        b.state === "approved" &&
        (!Number.isInteger(person) ||
          person < 1 ||
          person >= n ||
          q("SELECT 1 FROM claims WHERE person=? AND state='approved'").get(
            person,
          ))
      )
        return fail("Fiche déjà attribuée ou invalide.");
      const change = q(
        "UPDATE claims SET state=?,person=?,proof=NULL WHERE id=? AND state=?",
      ).run(
        b.state,
        person,
        b.id,
        b.state === "revoked" ? "approved" : "pending",
      );
      return change.changes ? ok() : fail();
    }
    return fail();
  }
  return {
    handle,
    close() {
      clearInterval(cleanup);
      db.close();
    },
  };
}
