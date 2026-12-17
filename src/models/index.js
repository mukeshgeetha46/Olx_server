import { DataTypes } from 'sequelize';
import { db } from '../config/database.js';

function id() {
  return { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true, allowNull: false };
}

function foreignId(allowNull = false) {
  return { type: DataTypes.INTEGER.UNSIGNED, allowNull };
}

export const User = db.define('User', {
  id: id(),
  name: { type: DataTypes.STRING(100), allowNull: false },
  email: { type: DataTypes.STRING(320), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING(60), allowNull: false },
  phone: DataTypes.STRING(32),
  avatar: DataTypes.STRING(255),
  role: { type: DataTypes.ENUM('user', 'admin'), allowNull: false, defaultValue: 'user' },
  isBlocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  sessionVersion: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  chatNotifications: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  listingCredits: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 },
}, { tableName: 'users', defaultScope: { attributes: { exclude: ['passwordHash'] } } });

export const Category = db.define('Category', {
  id: id(),
  name: { type: DataTypes.STRING(100), allowNull: false },
  parentId: foreignId(true),
}, { tableName: 'categories' });

export const Ad = db.define('Ad', {
  id: id(),
  title: { type: DataTypes.STRING(150), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: false },
  price: { type: DataTypes.DECIMAL(12, 2).UNSIGNED, allowNull: false },
  categoryId: foreignId(),
  location: { type: DataTypes.STRING(150), allowNull: false },
  locationLatitude: DataTypes.DECIMAL(6, 3),
  locationLongitude: DataTypes.DECIMAL(6, 3),
  firstPublishedAt: DataTypes.DATE,
  status: {
    type: DataTypes.ENUM('pending', 'active', 'sold', 'rejected'),
    allowNull: false,
    defaultValue: 'pending',
  },
  rejectionReason: DataTypes.STRING(500),
  sellerId: foreignId(),
}, { tableName: 'ads' });

export const AdImage = db.define('AdImage', {
  id: id(),
  adId: foreignId(),
  filename: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  position: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
}, { tableName: 'ad_images' });

export const UserFollow = db.define('UserFollow', {
  id: id(),
  followerId: foreignId(),
  sellerId: foreignId(),
}, { tableName: 'user_follows' });

export const ListingPackagePayment = db.define('ListingPackagePayment', {
  id: id(),
  userId: foreignId(true),
  packageCode: DataTypes.STRING(24),
  credits: DataTypes.INTEGER.UNSIGNED,
  amount: DataTypes.INTEGER.UNSIGNED,
  reference: DataTypes.STRING(40),
  providerId: DataTypes.STRING(80),
  checkoutUrl: DataTypes.STRING(500),
  status: { type: DataTypes.STRING(16), defaultValue: 'pending' },
}, { tableName: 'listing_package_payments' });

export const ListingNotification = db.define('ListingNotification', {
  id: id(),
  recipientId: foreignId(),
  adId: foreignId(),
  readAt: DataTypes.DATE,
}, { tableName: 'listing_notifications' });

export const AdSale = db.define('AdSale', {
  id: id(),
  adId: foreignId(true),
  buyerId: foreignId(true),
  adTitle: { type: DataTypes.STRING(150), allowNull: false },
  listedPrice: { type: DataTypes.DECIMAL(12, 2).UNSIGNED, allowNull: false },
  location: { type: DataTypes.STRING(150), allowNull: false },
}, { tableName: 'ad_sales' });

export const Favorite = db.define('Favorite', {
  id: id(),
  userId: foreignId(),
  adId: foreignId(),
}, { tableName: 'favorites' });

export const Conversation = db.define('Conversation', {
  id: id(),
  adId: foreignId(),
  buyerId: foreignId(),
  buyerReadMessageId: DataTypes.INTEGER.UNSIGNED,
  sellerReadMessageId: DataTypes.INTEGER.UNSIGNED,
}, { tableName: 'conversations' });

export const Message = db.define('Message', {
  id: id(),
  conversationId: foreignId(),
  senderId: foreignId(),
  body: { type: DataTypes.TEXT, allowNull: false },
}, { tableName: 'messages' });

export const Report = db.define('Report', {
  id: id(),
  adId: foreignId(true),
  adTitle: { type: DataTypes.STRING(150), allowNull: false },
  reporterId: foreignId(),
  reason: { type: DataTypes.STRING(500), allowNull: false },
  status: {
    type: DataTypes.ENUM('pending', 'resolved', 'dismissed'),
    allowNull: false,
    defaultValue: 'pending',
  },
}, { tableName: 'reports' });

Category.belongsTo(Category, { as: 'parent', foreignKey: 'parentId', onDelete: 'RESTRICT' });
Category.hasMany(Category, { as: 'children', foreignKey: 'parentId', onDelete: 'RESTRICT' });
Ad.belongsTo(Category, { as: 'category', foreignKey: 'categoryId', onDelete: 'RESTRICT' });
Ad.belongsTo(User, { as: 'seller', foreignKey: 'sellerId', onDelete: 'RESTRICT' });
Ad.hasMany(AdImage, { as: 'images', foreignKey: 'adId', onDelete: 'CASCADE' });
AdImage.belongsTo(Ad, { as: 'ad', foreignKey: 'adId', onDelete: 'CASCADE' });
UserFollow.belongsTo(User, { as: 'follower', foreignKey: 'followerId', onDelete: 'CASCADE' });
UserFollow.belongsTo(User, { as: 'seller', foreignKey: 'sellerId', onDelete: 'CASCADE' });
ListingNotification.belongsTo(Ad, { as: 'ad', foreignKey: 'adId', onDelete: 'CASCADE' });
AdSale.belongsTo(Ad, { as: 'ad', foreignKey: 'adId', onDelete: 'SET NULL' });
AdSale.belongsTo(User, { as: 'buyer', foreignKey: 'buyerId', onDelete: 'CASCADE' });
Favorite.belongsTo(User, { as: 'user', foreignKey: 'userId', onDelete: 'CASCADE' });
Favorite.belongsTo(Ad, { as: 'ad', foreignKey: 'adId', onDelete: 'CASCADE' });
Conversation.belongsTo(Ad, { as: 'ad', foreignKey: 'adId', onDelete: 'CASCADE' });
Conversation.belongsTo(User, { as: 'buyer', foreignKey: 'buyerId', onDelete: 'RESTRICT' });
Conversation.hasMany(Message, { as: 'messages', foreignKey: 'conversationId', onDelete: 'CASCADE' });
Message.belongsTo(Conversation, { as: 'conversation', foreignKey: 'conversationId', onDelete: 'CASCADE' });
Message.belongsTo(User, { as: 'sender', foreignKey: 'senderId', onDelete: 'RESTRICT' });
Report.belongsTo(Ad, { as: 'ad', foreignKey: 'adId', onDelete: 'SET NULL' });
Report.belongsTo(User, { as: 'reporter', foreignKey: 'reporterId', onDelete: 'RESTRICT' });
