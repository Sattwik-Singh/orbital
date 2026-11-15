/**
 * Planetary data for the Solar System experiment.
 *
 * ORBITAL ELEMENTS
 *   Source: JPL Solar System Dynamics, "Approximate Positions of the Planets",
 *   Table 1 — Keplerian elements with respect to the mean ecliptic and equinox
 *   of J2000, valid 1800 AD – 2050 AD.
 *   https://ssd.jpl.nasa.gov/planets/approx_pos.html
 *   (after E. M. Standish & J. G. Williams, "Orbital Ephemerides of the Sun,
 *   Moon, and Planets", Explanatory Supplement to the Astronomical Almanac.)
 *   Only the J2000 epoch values are used (T = 0, so the tabulated rates do not
 *   enter). "Earth" is the Earth–Moon barycentre, as in the table.
 *
 *   Columns: a [au], e, I [deg], L [deg], long. of perihelion ϖ [deg],
 *   long. of ascending node Ω [deg].
 *
 * MASSES
 *   Sun/planet mass ratios of the IAU 1976 system / JPL DE405 (planetary
 *   system barycentres, i.e. including moons); see IERS Conventions (2003),
 *   Table 3.1.
 *
 * RADII
 *   Mean radii in km (NASA planetary fact sheets, rounded); used only for the
 *   true-scale display, never by the physics.
 */
export interface PlanetRecord {
  name: string;
  a: number; e: number; I: number; L: number; longPeri: number; longNode: number;
  /** Mass of the Sun divided by the mass of the planetary system. */
  sunMassRatio: number;
  radiusKm: number;
  color: string;
}

export const SUN_RADIUS_KM = 695_700;

export const PLANETS_J2000: PlanetRecord[] = [
  { name: 'Mercury', a: 0.38709927, e: 0.20563593, I: 7.00497902, L: 252.25032350, longPeri: 77.45779628, longNode: 48.33076593, sunMassRatio: 6023600, radiusKm: 2440, color: '#b9b2a8' },
  { name: 'Venus', a: 0.72333566, e: 0.00677672, I: 3.39467605, L: 181.97909950, longPeri: 131.60246718, longNode: 76.67984255, sunMassRatio: 408523.71, radiusKm: 6052, color: '#e6c58a' },
  { name: 'Earth', a: 1.00000261, e: 0.01671123, I: -0.00001531, L: 100.46457166, longPeri: 102.93768193, longNode: 0.0, sunMassRatio: 328900.56, radiusKm: 6371, color: '#6ea8e6' },
  { name: 'Mars', a: 1.52371034, e: 0.09339410, I: 1.84969142, L: -4.55343205, longPeri: -23.94362959, longNode: 49.55953891, sunMassRatio: 3098708, radiusKm: 3390, color: '#e07a55' },
  { name: 'Jupiter', a: 5.20288700, e: 0.04838624, I: 1.30439695, L: 34.39644051, longPeri: 14.72847983, longNode: 100.47390909, sunMassRatio: 1047.3486, radiusKm: 69911, color: '#d9b48f' },
  { name: 'Saturn', a: 9.53667594, e: 0.05386179, I: 2.48599187, L: 49.95424423, longPeri: 92.59887831, longNode: 113.66242448, sunMassRatio: 3497.898, radiusKm: 58232, color: '#e8d59a' },
  { name: 'Uranus', a: 19.18916464, e: 0.04725744, I: 0.77263783, L: 313.23810451, longPeri: 170.95427630, longNode: 74.01692503, sunMassRatio: 22902.98, radiusKm: 25362, color: '#9fd8d8' },
  { name: 'Neptune', a: 30.06992276, e: 0.00859048, I: 1.77004347, L: -55.12002969, longPeri: 44.96476227, longNode: 131.78422574, sunMassRatio: 19412.24, radiusKm: 24622, color: '#6f8fe8' },
];
