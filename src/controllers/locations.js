import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { jwtSecret } from '../config/auth.js';
import { httpError, respond } from '../utils/http.js';

const issuer = 'quicksell-location';
const locationQuery = z.strictObject({ q: z.string().trim().min(2).max(150) });
const photonUrl = process.env.PHOTON_URL || 'https://photon.komoot.io/api';
const unavailable = 'Location search is temporarily unavailable. Try again.';
const placeTypes = new Set(['city', 'town', 'village', 'hamlet', 'suburb', 'quarter', 'neighbourhood', 'borough', 'locality', 'municipality']);

async function findPlaces(q) {
  const url = new URL(photonUrl);
  url.searchParams.set('q', q);
  url.searchParams.set('countrycode', 'IN');
  url.searchParams.set('limit', '8');
  for (const layer of ['city', 'district', 'locality']) url.searchParams.append('layer', layer);

  let data;
  try {
    const result = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } });
    if (!result.ok) throw new Error();
    data = await result.json();
    if (!Array.isArray(data?.features)) throw new Error();
  } catch {
    throw httpError(503, unavailable);
  }

  const places = new Map();
  for (const feature of data.features) {
    const place = feature?.properties;
    if (place?.countrycode !== 'IN' || typeof place.name !== 'string' || !place.name.trim() || place.name.length > 150) continue;
    if (!(place.osm_key === 'place' && placeTypes.has(place.osm_value)) && !(place.osm_key === 'boundary' && place.osm_value === 'administrative')) continue;
    const parts = [place.name, place.city || place.district || place.county, place.state]
      .filter((part) => typeof part === 'string' && part.trim()).map((part) => part.trim());
    const label = [...new Set(parts)].reduce((address, part) => {
      const next = address ? `${address}, ${part}` : part;
      return next.length <= 150 ? next : address;
    }, '');
    const [lng, lat] = Array.isArray(feature.geometry?.coordinates) ? feature.geometry.coordinates : [];
    if (label && !places.has(label) && validPoint(lat, lng)) {
      places.set(label, { label, latitude: Number(lat.toFixed(3)), longitude: Number(lng.toFixed(3)) });
    }
  }
  return Array.from(places.values());
}

function validPoint(latitude, longitude) {
  return Number.isFinite(latitude) && Math.abs(latitude) <= 85 && Number.isFinite(longitude) && Math.abs(longitude) <= 180;
}

export async function searchLocations(request, response) {
  const { q } = locationQuery.parse(request.query);
  const places = await findPlaces(q);
  const options = places.slice(0, 6).map(({ label, latitude, longitude }) => ({
    label,
    token: jwt.sign({ label, latitude, longitude }, jwtSecret, {
      issuer, subject: String(request.user.id), algorithm: 'HS256', expiresIn: '2h',
    }),
  }));
  return respond(response.set('Cache-Control', 'private, no-store'), options);
}

const locationParts = (label) => label.normalize('NFKC').toLowerCase().split(',').map((part) => part.trim().replace(/\s+/g, ' '));

export async function locateSavedPlace(label) {
  if (label.trim().length < 2) return null;
  const parts = locationParts(label);
  const matches = (await findPlaces(label)).filter((place) => {
    const names = locationParts(place.label);
    return parts[0] === names[0] && parts.every((part) => names.includes(part));
  });
  const [first] = matches;
  if (!first || matches.some(({ latitude, longitude }) => Math.hypot(latitude - first.latitude, longitude - first.longitude) > 0.05)) return null;
  return { latitude: first.latitude, longitude: first.longitude };
}

export function verifyLocation(label, token, userId) {
  try {
    const choice = jwt.verify(token, jwtSecret, { issuer, subject: String(userId), algorithms: ['HS256'] });
    if (choice.label === label && validPoint(choice.latitude, choice.longitude)) {
      return { locationLatitude: choice.latitude, locationLongitude: choice.longitude };
    }
  } catch {
    // Missing, expired, or invalid selections all require the same next step.
  }
  throw httpError(400, 'Select a location from the suggestions.');
}
