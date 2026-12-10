import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { authenticate, signAccessToken } from '../middleware/auth.js';
import { audit } from '../services/audit.js';
import { findByUnique, create } from '../services/store.js';
import { asyncRoute, sendData, validate, HttpError } from '../utils/http.js';
import { loginSchema, registerSchema } from '../utils/schemas.js';

const router = Router();

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

router.post('/register', validate(registerSchema), asyncRoute(async (req, res) => {
  const { name, email, password } = req.validated.body;
  if (await findByUnique('users', 'email', email)) throw new HttpError(409, 'An account with this email already exists.', 'EMAIL_ALREADY_REGISTERED');
  const user = await create('users', {
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'COORDINATOR',
  });
  await audit({ actorId: user.id, action: 'account_registered', entityType: 'User', entityId: user.id });
  sendData(res, { user: publicUser(user), token: signAccessToken(user) }, 201);
}));

router.post('/login', validate(loginSchema), asyncRoute(async (req, res) => {
  const { email, password } = req.validated.body;
  const user = await findByUnique('users', 'email', email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS');
  }
  await audit({ actorId: user.id, action: 'account_login', entityType: 'User', entityId: user.id });
  sendData(res, { user: publicUser(user), token: signAccessToken(user) });
}));

router.post('/logout', authenticate, asyncRoute(async (req, res) => {
  await audit({ actorId: req.user.id, action: 'account_logout', entityType: 'User', entityId: req.user.id });
  sendData(res, { message: 'Signed out. Remove the access token from this device.' });
}));

router.get('/me', authenticate, (req, res) => sendData(res, { user: req.user }));

export default router;
