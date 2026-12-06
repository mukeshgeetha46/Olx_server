import { db } from '../config/database.js';
import { Ad, Category } from '../models/index.js';
import { httpError, respond } from '../utils/http.js';
import { entityId } from '../validators/ads.js';

function requireRoot(parent) {
  if (!parent || parent.parentId !== null) throw httpError(400, 'Choose a top-level parent category.');
}

export async function createCategory(request, response) {
  const { name, parentId } = request.input;
  const category = await db.transaction(async (transaction) => {
    if (parentId !== null) {
      const parent = await Category.findByPk(parentId, { transaction, lock: transaction.LOCK.UPDATE });
      requireRoot(parent);
    }
    return Category.create({ name, parentId }, { transaction });
  });
  return respond(response, category, 'Category created.', 201);
}

export async function updateCategory(request, response) {
  const id = entityId.parse(request.params.id);
  const fields = request.input;
  if (fields.parentId === id) throw httpError(400, 'A category cannot be its own parent.');

  const category = await db.transaction(async (transaction) => {
    const parentId = fields.parentId;
    const ids = parentId ? [id, parentId] : [id];
    const locked = await Category.findAll({
      where: { id: ids }, order: [['id', 'ASC']], transaction, lock: transaction.LOCK.UPDATE,
    });
    const current = locked.find((row) => row.id === id);
    if (!current) throw httpError(404, 'Category not found.');
    if (parentId && parentId !== current.parentId) {
      requireRoot(locked.find((row) => row.id === parentId));
      if (await Category.count({ where: { parentId: id }, transaction })) {
        throw httpError(409, 'Move the subcategories before changing this category’s parent.');
      }
    }
    return current.update(fields, { transaction });
  });
  return respond(response, category, 'Category updated.');
}

export async function deleteCategory(request, response) {
  const id = entityId.parse(request.params.id);
  await db.transaction(async (transaction) => {
    const category = await Category.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!category) throw httpError(404, 'Category not found.');
    if (await Category.count({ where: { parentId: id }, transaction })) {
      throw httpError(409, 'Remove or move this category’s subcategories first.');
    }
    if (await Ad.count({ where: { categoryId: id }, transaction })) {
      throw httpError(409, 'This category contains ads.');
    }
    await category.destroy({ transaction });
  });
  return respond(response, null, 'Category deleted.');
}
