export const adCardFields = ['id', 'title', 'price', 'location', 'categoryId', 'status', 'createdAt'];

export const categoryInclude = { association: 'category', attributes: ['id', 'name', 'parentId'] };
export const imageInclude = {
  association: 'images', attributes: ['id', 'position'], separate: true,
  order: [['position', 'ASC'], ['id', 'ASC']],
};

export function adData(ad, detail = false) {
  const { id, title, description, price, location, categoryId, status, rejectionReason, category, seller, createdAt, images } = ad;
  const data = {
    id, title, price: String(price), location, categoryId, status, category, createdAt,
    images: images.map((image) => ({ id: image.id, url: `/api/ad-images/${image.id}` })),
  };
  if (!detail) return data;

  return {
    ...data,
    description,
    locationPoint: ad.locationLatitude != null && ad.locationLongitude != null
      ? { latitude: Number(ad.locationLatitude), longitude: Number(ad.locationLongitude) } : null,
    rejectionReason: status === 'rejected' ? rejectionReason : null,
    seller: {
      id: seller.id,
      name: seller.name,
      avatarUrl: seller.avatar ? `/uploads/avatars/${encodeURIComponent(seller.avatar)}` : null,
      memberSince: seller.createdAt ? new Date(seller.createdAt).getUTCFullYear() : null,
    },
  };
}
