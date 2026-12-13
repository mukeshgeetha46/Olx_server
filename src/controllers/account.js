import bcrypt from 'bcrypt';
import { UniqueConstraintError } from 'sequelize';
import { db } from '../config/database.js';
import { User } from '../models/index.js';
import { httpError, respond } from '../utils/http.js';
import { avatarsDir, discardImage, saveImage } from '../utils/images.js';
import { clearSession, setSession } from '../utils/session.js';

function profile(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    avatarUrl: user.avatar ? `/uploads/avatars/${encodeURIComponent(user.avatar)}` : null,
    role: user.role,
  };
}

export async function register(request, response) {
  const { name, email, password, phone } = request.input;
  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    user = await User.create({ name, email, passwordHash, phone });
  } catch (error) {
    if (error instanceof UniqueConstraintError) throw httpError(409, 'An account already uses this email.');
    throw error;
  }

  setSession(response, user.id);
  return respond(response, profile(user), 'Account created.', 201);
}

export async function login(request, response) {
  const { email, password } = request.input;
  const user = await User.unscoped().findOne({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw httpError(401, 'Email or password is incorrect.');
  }
  if (user.isBlocked) throw httpError(403, 'This account is blocked.');

  setSession(response, user.id);
  return respond(response, profile(user), 'Signed in.');
}

export function logout(_request, response) {
  clearSession(response);
  return respond(response, null, 'Signed out.');
}

export function me(request, response) {
  return respond(response, profile(request.user));
}

export async function updateProfile(request, response) {
  const fields = request.input;
  if (Object.keys(fields).length === 0 && !request.file) throw httpError(400, 'Provide a profile update.');

  let avatar;
  let previousAvatar;
  let account;
  try {
    account = await db.transaction(async (transaction) => {
      const user = await User.findByPk(request.user.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!user) throw httpError(401, 'Please sign in.');
      if (user.isBlocked) throw httpError(403, 'This account is blocked.');

      if (request.file) {
        avatar = await saveImage(avatarsDir, request.file);
        previousAvatar = user.avatar;
        fields.avatar = avatar;
      }

      await user.update(fields, { transaction });
      return user;
    });
  } catch (error) {
    await discardImage(avatarsDir, avatar);
    throw error;
  }

  await discardImage(avatarsDir, previousAvatar);
  return respond(response, profile(account), 'Profile saved.');
}
