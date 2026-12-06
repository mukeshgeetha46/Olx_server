import express, { Router } from 'express';
import { closeReport, dashboard, deleteAdminAd, listAdminAds, listReports, listUsers, moderateAd, removeReportedAd, setUserBlocked } from '../controllers/admin.js';
import { createCategory, deleteCategory, updateCategory } from '../controllers/adminCategories.js';
import { listCategories } from '../controllers/categories.js';
import { requireAdmin, requireUser } from '../middleware/auth.js';
import { validateBody } from '../middleware/validateBody.js';
import { blockBody, categoryBody, moderationBody, reportStatusBody, updateCategoryBody } from '../validators/admin.js';

const admin = Router();
admin.use((_request, response, next) => {
  response.set('Cache-Control', 'private, no-store');
  next();
});
admin.use(requireUser, requireAdmin, express.json());

admin.get('/dashboard', dashboard);
admin.get('/ads', listAdminAds);
admin.patch('/ads/:id/moderation', validateBody(moderationBody), moderateAd);
admin.delete('/ads/:id', deleteAdminAd);
admin.get('/users', listUsers);
admin.patch('/users/:id/block', validateBody(blockBody), setUserBlocked);
admin.get('/categories', listCategories);
admin.post('/categories', validateBody(categoryBody), createCategory);
admin.patch('/categories/:id', validateBody(updateCategoryBody), updateCategory);
admin.delete('/categories/:id', deleteCategory);
admin.get('/reports', listReports);
admin.patch('/reports/:id', validateBody(reportStatusBody), closeReport);
admin.delete('/reports/:id/ad', removeReportedAd);

export default admin;
