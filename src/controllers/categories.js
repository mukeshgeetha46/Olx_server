import { Category } from '../models/index.js';
import { respond } from '../utils/http.js';

export async function listCategories(_request, response) {
  const categories = await Category.findAll({
    attributes: ['id', 'name', 'parentId'],
    order: [['name', 'ASC'], ['id', 'ASC']],
  });
  return respond(response, categories);
}
