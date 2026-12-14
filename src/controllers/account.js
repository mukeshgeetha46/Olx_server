import bcrypt from 'bcrypt';
import { UniqueConstraintError } from 'sequelize';
import { db } from '../config/database.js';
import { Ad, Conversation, Message, Report, User } from '../models/index.js';
import { httpError, respond } from '../utils/http.js';
import { avatarsDir, discardImage, saveImage } from '../utils/images.js';
import { deleteAdRecord, discardAdImages } from '../utils/removeAd.js';
import { clearSession, setSession } from '../utils/session.js';

function profile(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    avatarUrl: user.avatar ? `/uploads/avatars/${encodeURIComponent(user.avatar)}` : null,
    role: user.role,
    chatNotifications: user.chatNotifications,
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

  setSession(response, user.id, user.sessionVersion);
  return respond(response, profile(user), 'Account created.', 201);
}

export async function login(request, response) {
  const { email, password } = request.input;
  const user = await User.unscoped().findOne({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw httpError(401, 'Email or password is incorrect.');
  }
  if (user.isBlocked) throw httpError(403, 'This account is blocked.');

  setSession(response, user.id, user.sessionVersion);
  return respond(response, profile(user), 'Signed in.');
}

export function logout(_request, response) {
  clearSession(response);
  return respond(response, null, 'Signed out.');
}

export function me(request, response) {
  return respond(response, profile(request.user));
}

export async function logoutAll(request, response) {
  const { id, sessionVersion } = request.user;
  await User.update({ sessionVersion: sessionVersion + 1 }, { where: { id, sessionVersion } });
  clearSession(response);
  return respond(response, null, 'Signed out on all devices.');
}

async function verifyCurrentPassword(request, transaction) {
  const user = await User.unscoped().findByPk(request.user.id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!user || user.isBlocked || user.sessionVersion !== request.user.sessionVersion) throw httpError(401, 'Please sign in again.');
  if (!(await bcrypt.compare(request.input.currentPassword, user.passwordHash))) throw httpError(400, 'Current password is incorrect.');
  return user;
}

export async function changePassword(request, response) {
  await db.transaction(async (transaction) => {
    const user = await verifyCurrentPassword(request, transaction);
    const passwordHash = await bcrypt.hash(request.input.newPassword, 12);
    await user.update({ passwordHash, sessionVersion: user.sessionVersion + 1 }, { transaction });
  });
  clearSession(response);
  return respond(response, null, 'Password changed. Sign in with your new password.');
}

export async function saveNotifications(request, response) {
  const { id, sessionVersion } = request.user;
  const [updated] = await User.update(request.input, { where: { id, sessionVersion, isBlocked: false } });
  if (!updated) throw httpError(401, 'Please sign in again.');
  return respond(response, request.input, 'Notification preference saved.');
}

export async function deleteAccount(request, response) {
  const { avatar, files } = await db.transaction(async (transaction) => {
    const user = await verifyCurrentPassword(request, transaction);
    const listings = await Ad.findAll({
      where: { sellerId: user.id }, order: [['id', 'ASC']], transaction, lock: transaction.LOCK.UPDATE,
    });
    const files = [];
    for (const ad of listings) files.push(...await deleteAdRecord(ad, transaction));
    await Conversation.destroy({ where: { buyerId: user.id }, transaction });
    await Message.destroy({ where: { senderId: user.id }, transaction });
    await Report.destroy({ where: { reporterId: user.id }, transaction });
    await user.destroy({ transaction });
    return { avatar: user.avatar, files };
  });
  await Promise.all([discardImage(avatarsDir, avatar), discardAdImages(files)]);
  clearSession(response);
  return respond(response, null, 'Account deleted.');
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
