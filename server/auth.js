import bcrypt from 'bcryptjs';
import { ApiError } from './validation.js';

const dummy = bcrypt.hashSync('unused-dummy-password', 12);
export const publicUser = user => user ? { id: user.id, username: user.username, name: user.name, role: user.role, enabled: user.enabled !== false } : null;
const currentCredentials = (req, user) => Number(req.session?.credentialVersion || 0) === Number(user?.credentialVersion || 0);

export async function authenticate(store, username, password) {
  const user = await store.find('users', 'username', String(username || '').trim().toLowerCase());
  const matches = await bcrypt.compare(String(password || ''), user?.passwordHash || dummy);
  if (!user || user.enabled === false || !matches) throw new ApiError(401, 'invalid_credentials', 'Incorrect username or password.');
  return publicUser(user);
}

export const requireStaff = store => async (req, _res, next) => {
  try {
    if (!req.session?.userId) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    const user = await store.get('users', req.session.userId);
    if (!user || user.enabled === false || !['owner', 'staff'].includes(user.role) || !currentCredentials(req, user)) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    req.staff = publicUser(user);
    next();
  } catch (error) { next(error); }
};

export const requireOwner = store => async (req, _res, next) => {
  try {
    if (!req.session?.userId) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    const user = await store.get('users', req.session.userId);
    if (!user || user.enabled === false || !currentCredentials(req, user)) throw new ApiError(401, 'unauthorized', 'Sign in to continue.');
    if (user.role !== 'owner') throw new ApiError(403, 'owner_required', 'Only the shop owner can access this area.');
    req.staff = publicUser(user);
    next();
  } catch (error) { next(error); }
};
