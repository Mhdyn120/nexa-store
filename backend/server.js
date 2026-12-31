import express from "express";
import helmet from "helmet";
import cors from "cors";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse
} from "@simplewebauthn/server";
import { readFile } from "node:fs/promises";

const { Pool } = pg;
const app = express();
const required = ["DATABASE_URL","SESSION_SECRET","ADMIN_EMAIL","ADMIN_PASSWORD_HASH","RP_ID","ORIGIN"];
for (const key of required) if (!process.env[key]) console.error("Missing required environment variable:", key);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false } });
const PgSession = connectPgSimple(session);
const origin = process.env.ORIGIN;
const rpID = process.env.RP_ID;
const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();
let adminId;

app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin, credentials: true, methods: ["GET","POST","PUT","DELETE","OPTIONS"], allowedHeaders: ["Content-Type"] }));
app.use(express.json({ limit: "1mb" }));
app.use(session({
  store: new PgSession({ pool, createTableIfMissing: true }),
  name: "nexa_admin",
  secret: process.env.SESSION_SECRET || "not-configured",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: true, sameSite: "none", maxAge: 8 * 60 * 60 * 1000 }
}));
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: "draft-8", legacyHeaders: false });
const requireAdmin = (req,res,next) => req.session?.adminId === adminId ? next() : res.status(401).json({ error:"authentication_required" });

async function init() {
  const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  await pool.query(schema);
  const admin = await pool.query("INSERT INTO admins(email) VALUES($1) ON CONFLICT(email) DO UPDATE SET email=EXCLUDED.email RETURNING id", [adminEmail]);
  adminId = String(admin.rows[0].id);
}
app.get("/healthz", async (_req,res) => {
  try { await pool.query("SELECT 1"); res.json({ ok:true, service:"nexa-digital-api" }); }
  catch { res.status(503).json({ ok:false }); }
});
app.get("/api/auth/status", (req,res) => res.json({ authenticated: req.session?.adminId === adminId, passkeyReady: Boolean(req.session?.adminId === adminId) }));
app.post("/api/auth/password", loginLimiter, async (req,res) => {
  const email = String(req.body?.email || "").toLowerCase();
  const password = String(req.body?.password || "");
  const valid = email === adminEmail && await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH || "$2a$12$invalid.invalid.invalid.invalid.invalid.invalid.invalid.invalid");
  if (!valid) return res.status(401).json({ error:"invalid_credentials" });
  req.session.adminId = adminId;
  req.session.email = adminEmail;
  res.json({ ok:true, next:"register_or_use_passkey" });
});
app.post("/api/auth/passkey/register-options", requireAdmin, async (req,res) => {
  const existing = await pool.query("SELECT credential_id, transports FROM admin_passkeys WHERE admin_id=$1", [adminId]);
  const options = await generateRegistrationOptions({
    rpName:"NEXA DIGITAL Admin", rpID, userID:Buffer.from(adminId),
    userName:adminEmail, userDisplayName:"NEXA DIGITAL Administrator",
    attestationType:"none", excludeCredentials:existing.rows.map(x=>({ id:x.credential_id, transports:x.transports })),
    authenticatorSelection:{ residentKey:"preferred", userVerification:"required" }
  });
  req.session.registrationChallenge = options.challenge;
  res.json(options);
});
app.post("/api/auth/passkey/register-verify", requireAdmin, async (req,res) => {
  try {
    const verification = await verifyRegistrationResponse({
      response:req.body, expectedChallenge:req.session.registrationChallenge,
      expectedOrigin:origin, expectedRPID:rpID, requireUserVerification:true
    });
    delete req.session.registrationChallenge;
    if (!verification.verified || !verification.registrationInfo) return res.status(400).json({ error:"passkey_verification_failed" });
    const info = verification.registrationInfo;
    const credential = info.credential;
    await pool.query(
      "INSERT INTO admin_passkeys(admin_id,credential_id,public_key,counter,transports) VALUES($1,$2,$3,$4,$5) ON CONFLICT(credential_id) DO NOTHING",
      [adminId, credential.id, Buffer.from(credential.publicKey), credential.counter, credential.transports || []]
    );
    res.json({ verified:true });
  } catch { res.status(400).json({ error:"passkey_verification_failed" }); }
});
app.post("/api/auth/passkey/options", loginLimiter, async (req,res) => {
  const rows = await pool.query("SELECT credential_id, transports FROM admin_passkeys WHERE admin_id=$1", [adminId]);
  if (!rows.rowCount) return res.status(404).json({ error:"no_passkey_registered" });
  const options = await generateAuthenticationOptions({
    rpID, allowCredentials:rows.rows.map(x=>({ id:x.credential_id, transports:x.transports })),
    userVerification:"required"
  });
  req.session.authenticationChallenge = options.challenge;
  res.json(options);
});
app.post("/api/auth/passkey/verify", loginLimiter, async (req,res) => {
  try {
    const id = req.body?.id;
    const result = await pool.query("SELECT * FROM admin_passkeys WHERE admin_id=$1 AND credential_id=$2", [adminId,id]);
    if (!result.rowCount) return res.status(401).json({ error:"unknown_passkey" });
    const row = result.rows[0];
    const verification = await verifyAuthenticationResponse({
      response:req.body, expectedChallenge:req.session.authenticationChallenge,
      expectedOrigin:origin, expectedRPID:rpID, requireUserVerification:true,
      credential:{ id:row.credential_id, publicKey:row.public_key, counter:Number(row.counter), transports:row.transports }
    });
    delete req.session.authenticationChallenge;
    if (!verification.verified) return res.status(401).json({ error:"passkey_verification_failed" });
    await pool.query("UPDATE admin_passkeys SET counter=$1 WHERE id=$2", [verification.authenticationInfo.newCounter,row.id]);
    req.session.adminId = adminId;
    req.session.email = adminEmail;
    res.json({ verified:true });
  } catch { res.status(401).json({ error:"passkey_verification_failed" }); }
});
app.post("/api/auth/logout", (req,res) => req.session.destroy(() => res.json({ ok:true })));
app.get("/api/admin/products", requireAdmin, async (_req,res) => {
  const r = await pool.query("SELECT * FROM products ORDER BY id DESC");
  res.json(r.rows);
});
app.post("/api/admin/products", requireAdmin, async (req,res) => {
  const p = req.body || {};
  if (!p.title_fa || !p.category || !Number.isFinite(Number(p.price)) || Number(p.price)<0) return res.status(400).json({error:"invalid_product"});
  const r = await pool.query(
    "INSERT INTO products(sku,title_fa,title_en,description_fa,description_en,category,price,currency,image_url,delivery_type,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *",
    [p.sku||null,p.title_fa,p.title_en||null,p.description_fa||null,p.description_en||null,p.category,Number(p.price),p.currency||"IRR",p.image_url||null,p.delivery_type||"manual",p.active!==false]
  );
  res.status(201).json(r.rows[0]);
});
app.put("/api/admin/products/:id", requireAdmin, async (req,res) => {
  const p=req.body||{};
  const r=await pool.query("UPDATE products SET title_fa=COALESCE($1,title_fa),title_en=COALESCE($2,title_en),description_fa=COALESCE($3,description_fa),description_en=COALESCE($4,description_en),category=COALESCE($5,category),price=COALESCE($6,price),currency=COALESCE($7,currency),image_url=COALESCE($8,image_url),delivery_type=COALESCE($9,delivery_type),active=COALESCE($10,active),updated_at=NOW() WHERE id=$11 RETURNING *",
  [p.title_fa??null,p.title_en??null,p.description_fa??null,p.description_en??null,p.category??null,p.price==null?null:Number(p.price),p.currency??null,p.image_url??null,p.delivery_type??null,p.active??null,req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:"not_found"});
  res.json(r.rows[0]);
});
app.get("/api/admin/orders", requireAdmin, async (_req,res) => {
  const r=await pool.query("SELECT * FROM orders ORDER BY created_at DESC LIMIT 200");
  res.json(r.rows);
});
app.patch("/api/admin/orders/:id/status", requireAdmin, async (req,res) => {
  const allowed=["pending","awaiting_payment","paid","processing","fulfilled","cancelled","refunded"];
  if(!allowed.includes(req.body?.status)) return res.status(400).json({error:"invalid_status"});
  const r=await pool.query("UPDATE orders SET status=$1 WHERE id=$2 RETURNING *",[req.body.status,req.params.id]);
  if(!r.rowCount) return res.status(404).json({error:"not_found"});
  res.json(r.rows[0]);
});
app.use((err,_req,res,_next) => { console.error(err); res.status(500).json({error:"internal_error"}); });

await init();
const port = Number(process.env.PORT || 10000);
app.listen(port, "0.0.0.0", () => console.log("NEXA DIGITAL API listening on", port));