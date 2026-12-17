import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { clientOrigin } from '../config/auth.js';
import { db } from '../config/database.js';
import { ListingPackagePayment, User } from '../models/index.js';
import { httpError, respond } from '../utils/http.js';
import { entityId } from '../validators/ads.js';

const packages = [
  { code: 'starter', name: 'Starter', credits: 1, amount: 4900 },
  { code: 'plus', name: 'Plus', credits: 5, amount: 19900 },
  { code: 'pro', name: 'Pro', credits: 15, amount: 49900 },
];
const keyId = process.env.RAZORPAY_KEY_ID?.trim();
const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
const paymentMode = process.env.LISTING_PACKAGE_PAYMENT_MODE?.trim() || 'demo';
const demo = paymentMode === 'demo';
const enabled = paymentMode === 'razorpay' && Boolean(keyId && secret);

async function razorpay(path, body) {
  if (!enabled) throw httpError(503, 'Package payments are currently unavailable.');
  try {
    const result = await fetch(`https://api.razorpay.com/v1/payment_links${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (result.ok) return await result.json();
  } catch {
    // Razorpay errors are returned without exposing any credentials or provider response bodies.
  }
  throw httpError(502, 'Could not reach package checkout. Try again shortly.');
}

export async function listingPackages(request, response) {
  const pending = await ListingPackagePayment.findAll({
    where: { userId: request.user.id, status: 'pending' },
    attributes: ['id', 'packageCode', 'checkoutUrl'],
  });
  return respond(response.set('Cache-Control', 'private, no-store'), {
    credits: request.user.listingCredits, packages, pending, enabled, demo,
  });
}

export async function completeDemoPackage(request, response) {
  if (!demo) throw httpError(404, 'Demo checkout is unavailable.');
  const { code, requestId } = z.strictObject({ code: z.string(), requestId: z.uuid() }).parse(request.body);
  const chosen = packages.find((item) => item.code === code);
  if (!chosen) throw httpError(400, 'Select a listing package.');

  await db.transaction(async (transaction) => {
    const user = await User.findByPk(request.user.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.isBlocked) throw httpError(401, 'Please sign in again.');

    const providerId = `demo_${user.id}_${requestId.toLowerCase()}`;
    const completed = await ListingPackagePayment.findOne({ where: { providerId }, transaction });
    if (completed) {
      if (completed.packageCode !== code) throw httpError(409, 'This checkout already used a different package.');
      return;
    }
    if (user.listingCredits > 0) throw httpError(409, 'Use your remaining listing credits before starting another demo checkout.');

    await ListingPackagePayment.create({
      userId: user.id, packageCode: code, credits: chosen.credits, amount: 0,
      reference: randomUUID(), providerId, checkoutUrl: '', status: 'credited',
    }, { transaction });
    await user.increment('listingCredits', { by: chosen.credits, transaction });
  });

  return respond(response, { status: 'credited' });
}

export async function startPackage(request, response) {
  if (!enabled) throw httpError(503, 'Package payments are currently unavailable.');
  const code = z.string().parse(request.body?.code);
  const chosen = packages.find((item) => item.code === code);
  if (!chosen) throw httpError(400, 'Select a listing package.');
  const payment = await db.transaction(async (transaction) => {
    const user = await User.findByPk(request.user.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.isBlocked) throw httpError(401, 'Please sign in again.');
    const pending = await ListingPackagePayment.findOne({
      where: { userId: user.id, packageCode: code, status: 'pending' }, transaction,
    });
    if (pending) return pending;

    const reference = randomUUID();
    const callback = new URL('/post-ad', clientOrigin);
    callback.searchParams.set('packagePayment', reference);
    const link = await razorpay('', {
      amount: chosen.amount, currency: 'INR', accept_partial: false, reference_id: reference,
      description: `QuickSell ${chosen.name} listing package`,
      callback_url: callback.href, callback_method: 'get',
    });
    if (!/^plink_[\w]+$/.test(link.id) || !/^https:\/\/(?:rzp\.io|[\w-]+\.razorpay\.com)\//i.test(link.short_url)) {
      throw httpError(502, 'Package checkout returned an invalid link.');
    }
    return ListingPackagePayment.create({
      userId: user.id, packageCode: code, credits: chosen.credits, amount: chosen.amount,
      reference, providerId: link.id, checkoutUrl: link.short_url,
    }, { transaction });
  });
  return respond(response, { checkoutUrl: payment.checkoutUrl });
}

export async function confirmPackage(request, response) {
  const { id, reference } = z.strictObject({
    id: entityId.optional(), reference: z.uuid().optional(),
  }).refine((value) => Boolean(value.id) !== Boolean(value.reference)).parse(request.body);
  const order = await ListingPackagePayment.findOne({
    where: { userId: request.user.id, ...(id ? { id } : { reference }) },
  });
  if (!order) throw httpError(404, 'Package payment not found.');
  if (order.status !== 'pending') return respond(response, { status: order.status });
  const link = await razorpay(`/${encodeURIComponent(order.providerId)}`);
  if (link.id !== order.providerId || link.reference_id !== order.reference || link.currency !== 'INR' || link.amount !== order.amount) {
    throw httpError(502, 'Package payment details could not be verified.');
  }
  const status = link.status === 'paid' && link.amount_paid === order.amount ? 'credited'
    : ['cancelled', 'expired'].includes(link.status) ? 'closed' : 'pending';
  if (status === 'pending') return respond(response, { status });

  const result = await db.transaction(async (transaction) => {
    const user = await User.findByPk(request.user.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || user.isBlocked) throw httpError(401, 'Please sign in again.');
    const current = await ListingPackagePayment.findByPk(order.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (current.status !== 'pending') return current.status;
    if (status === 'credited') await user.increment('listingCredits', { by: order.credits, transaction });
    await current.update({ status }, { transaction });
    return status;
  });
  return respond(response, { status: result });
}
