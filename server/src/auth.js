import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { config, hash, randomToken } from "./config.js";
import { query, one, audit } from "./db.js";
import { sendEmail } from "./services.js";
export const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
export function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  throw e;
}
export const safeUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  region: u.region,
  active: u.active,
});
export async function userFromToken(token) {
  try {
    const payload = jwt.verify(token, config.jwt);
    const user = await one("SELECT * FROM users WHERE id=$1 AND active=true", [
      payload.id,
    ]);
    return user && user.token_version === payload.v ? user : null;
  } catch {
    return null;
  }
}
export const authenticate = asyncRoute(async (req, res, next) => {
  req.user = await userFromToken(req.cookies.session);
  if (!req.user) fail(401, "Please sign in to continue.");
  next();
});
export const roles =
  (...allowed) =>
  (req, res, next) =>
    allowed.includes(req.user.role)
      ? next()
      : next(
          Object.assign(new Error("This account cannot perform this action."), {
            status: 403,
          }),
        );
function session(res, user) {
  res.cookie(
    "session",
    jwt.sign({ id: user.id, v: user.token_version }, config.jwt, {
      expiresIn: "8h",
    }),
    {
      httpOnly: true,
      sameSite: "strict",
      secure:
        res.req.secure ||
        (res.req.get("origin") || config.configuredAppUrl).startsWith("https:"),
      maxAge: 8 * 3600000,
      path: "/",
    },
  );
}
export function authorizeTourist(user, tourist, { staff = false } = {}) {
  if (!tourist) fail(404, "Tourist record not found.");
  if (["ADMIN", "SUPER_ADMIN"].includes(user.role)) return;
  if (user.role === "TOURIST" && tourist.user_id === user.id) return;
  if (user.role === "POLICE" && user.region === tourist.region) return;
  if (staff && user.role === "STAFF" && tourist.issued_by === user.id) return;
  fail(403, "This tourist is outside your permitted scope.");
}
export const authRouter = Router();
authRouter.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.demo ? 150 : 25,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again later." },
  }),
);
authRouter.post(
  "/login",
  asyncRoute(async (req, res) => {
    const data = z
      .object({ email: z.email(), password: z.string().min(1).max(128) })
      .parse(req.body);
    const user = await one("SELECT * FROM users WHERE email=$1", [
      data.email.toLowerCase(),
    ]);
    if (
      !user ||
      !user.active ||
      !(await bcrypt.compare(data.password, user.password_hash))
    )
      fail(401, "Email or password is incorrect.");
    session(res, user);
    await audit(user, "SIGN_IN", "session");
    res.json({ user: safeUser(user) });
  }),
);
authRouter.get("/me", authenticate, (req, res) =>
  res.json({ user: safeUser(req.user) }),
);
authRouter.post(
  "/logout",
  authenticate,
  asyncRoute(async (req, res) => {
    await query("UPDATE users SET token_version=token_version+1 WHERE id=$1", [
      req.user.id,
    ]);
    req.app
      .get("io")
      ?.in("user:" + req.user.id)
      .disconnectSockets(true);
    res.clearCookie("session", { path: "/" }).json({ ok: true });
  }),
);
const signupSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.email(),
    password: z.string().min(8).max(128),
  })
  .strict();
authRouter.post(
  "/signup",
  asyncRoute(async (req, res) => {
    const data = signupSchema.parse(req.body);
    data.email = data.email.toLowerCase();
    if (await one("SELECT id FROM users WHERE email=$1", [data.email]))
      fail(409, "An account already exists for this email.");
    const challenge = randomToken();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const payload = {
      name: data.name,
      password_hash: await bcrypt.hash(data.password, 12),
    };
    await query(
      "INSERT INTO auth_challenges(id,email,code_hash,purpose,payload,expires_at) VALUES($1,$2,$3,'SIGNUP',$4,now()+interval '10 minutes')",
      [challenge, data.email, hash(code), JSON.stringify(payload)],
    );
    await sendEmail(
      data.email,
      "Verify your tourist account",
      `Your verification code is ${code}. It expires in 10 minutes.`,
    );
    res.json({ challenge, demoCode: config.demo ? code : undefined });
  }),
);
authRouter.post(
  "/verify-otp",
  asyncRoute(async (req, res) => {
    const { challenge, code } = z
      .object({ challenge: z.string(), code: z.string().length(6) })
      .parse(req.body);
    const item = await one(
      "SELECT * FROM auth_challenges WHERE id=$1 AND purpose='SIGNUP' AND expires_at>now() AND attempts<5",
      [challenge],
    );
    if (!item) fail(400, "Verification has expired. Start signup again.");
    await query("UPDATE auth_challenges SET attempts=attempts+1 WHERE id=$1", [
      challenge,
    ]);
    if (item.code_hash !== hash(code))
      fail(400, "Incorrect verification code.");
    const user = await one(
      "INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'TOURIST') RETURNING *",
      [item.payload.name, item.email, item.payload.password_hash],
    );
    await query("DELETE FROM auth_challenges WHERE id=$1", [challenge]);
    session(res, user);
    res.status(201).json({ user: safeUser(user) });
  }),
);
authRouter.post(
  "/forgot-password",
  asyncRoute(async (req, res) => {
    const { email } = z.object({ email: z.email() }).parse(req.body);
    const user = await one("SELECT id FROM users WHERE email=$1", [
      email.toLowerCase(),
    ]);
    const token = randomToken();
    if (user) {
      await query(
        "INSERT INTO auth_challenges(id,email,code_hash,purpose,expires_at) VALUES($1,$2,$3,'RESET',now()+interval '15 minutes')",
        [hash(token), email.toLowerCase(), hash(token)],
      );
      await sendEmail(
        email,
        "Reset your password",
        `${config.appUrl}/reset-password?token=${token}`,
      );
    }
    res.json({
      message: "If that email is registered, a reset link has been prepared.",
      demoToken: config.demo && user ? token : undefined,
    });
  }),
);
authRouter.post(
  "/reset-password",
  asyncRoute(async (req, res) => {
    const { token, password } = z
      .object({ token: z.string(), password: z.string().min(8).max(128) })
      .parse(req.body);
    const record = await one(
      "SELECT * FROM auth_challenges WHERE id=$1 AND purpose='RESET' AND expires_at>now()",
      [hash(token)],
    );
    if (!record) fail(400, "Reset link is invalid or expired.");
    await query(
      "UPDATE users SET password_hash=$1,token_version=token_version+1 WHERE email=$2",
      [await bcrypt.hash(password, 12), record.email],
    );
    const user = await one("SELECT id FROM users WHERE email=$1", [
      record.email,
    ]);
    req.app
      .get("io")
      ?.in("user:" + user.id)
      .disconnectSockets(true);
    await query("DELETE FROM auth_challenges WHERE id=$1", [hash(token)]);
    res.json({ ok: true });
  }),
);
