import jwt from 'jsonwebtoken';
import { find } from '../services/store.js';
import { asyncRoute, HttpError } from '../utils/http.js';

function getJwtSecret() {
  const configured = process.env.JWT_SECRET;
  if (configured && configured.length >= 32 && !configured.toLowerCase().includes('replace-this')) return configured;
  if (process.env.NODE_ENV === 'production' || process.env.DEMO_MODE === 'false') {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  return 'placemate-local-demo-only-secret-change-before-deploy';
}

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, getJwtSecret(), { expiresIn: '8h' });
}

export const authenticate = asyncRoute(async (req, _res, next) => {
  const header = req.get('authorization');
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Sign in to continue.', 'AUTH_REQUIRED');
  let claims;
  try {
    claims = jwt.verify(header.slice(7), getJwtSecret());
  } catch {
    throw new HttpError(401, 'Your session has expired. Sign in again.', 'INVALID_TOKEN');
  }
  const user = await find('users', claims.sub);
  if (!user || user.role !== claims.role) throw new HttpError(401, 'Your session is no longer valid.', 'INVALID_TOKEN');
  req.user = { id: user.id, name: user.name, email: user.email, role: user.role };
  next();
});

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, 'You do not have permission to perform this action.', 'FORBIDDEN'));
    }
    return next();
  };
}
