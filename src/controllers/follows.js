import { User, UserFollow } from '../models/index.js';
import { httpError, respond } from '../utils/http.js';
import { readSession, sessionMatches } from '../utils/session.js';
import { entityId } from '../validators/ads.js';

const publicFields = ['id', 'name', 'avatar', 'createdAt'];
const activeAccount = { where: { isBlocked: false }, attributes: publicFields };

function publicProfile(user) {
  return {
    id: user.id, name: user.name, createdAt: user.createdAt,
    avatarUrl: user.avatar ? `/uploads/avatars/${encodeURIComponent(user.avatar)}` : null,
  };
}

export async function getPublicProfile(request, response) {
  const id = entityId.parse(request.params.id);
  const user = await User.findOne({ ...activeAccount, where: { ...activeAccount.where, id } });
  if (!user) throw httpError(404, 'Profile not found.');
  const session = readSession(request.headers.cookie);
  const viewer = session ? await User.findByPk(session.id, { attributes: ['id', 'isBlocked', 'sessionVersion'] }) : null;
  const [followers, following, relationship] = await Promise.all([
    UserFollow.count({ where: { sellerId: id }, include: [{ association: 'follower', where: { isBlocked: false } }] }),
    UserFollow.count({ where: { followerId: id }, include: [{ association: 'seller', where: { isBlocked: false } }] }),
    sessionMatches(session, viewer) && !viewer.isBlocked
      ? UserFollow.findOne({ where: { sellerId: id, followerId: viewer.id }, attributes: ['id'] }) : null,
  ]);
  return respond(response.set('Cache-Control', 'private, no-store'), {
    ...publicProfile(user), followers, following, isFollowing: Boolean(relationship),
  });
}

function myConnections(role) {
  return async (request, response) => {
    const isFollowers = role === 'follower';
    const rows = await UserFollow.findAll({
      where: { [isFollowers ? 'sellerId' : 'followerId']: request.user.id },
      include: [{ association: role, ...activeAccount }],
      order: [['id', 'DESC']],
    });
    return respond(response, rows.map((row) => publicProfile(row[role])));
  };
}

export const listFollowers = myConnections('follower');
export const listFollowing = myConnections('seller');

export async function followUser(request, response) {
  const sellerId = entityId.parse(request.params.id);
  const followerId = request.user.id;
  if (sellerId === followerId) throw httpError(400, 'You cannot follow your own profile.');
  if (!(await User.findOne({ where: { id: sellerId, isBlocked: false }, attributes: ['id'] }))) {
    throw httpError(404, 'Profile not found.');
  }
  await UserFollow.findOrCreate({ where: { followerId, sellerId } });
  return respond(response, { isFollowing: true });
}

export async function unfollowUser(request, response) {
  const sellerId = entityId.parse(request.params.id);
  await UserFollow.destroy({ where: { followerId: request.user.id, sellerId } });
  return respond(response, { isFollowing: false });
}
