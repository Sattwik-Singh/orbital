/**
 * Unit systems.
 *
 * Dimensionless: G = 1, the standard choice for theoretical N-body work.
 *
 * Astronomical: lengths in au, time in days, mass in solar masses. Then
 * G = k², where k = 0.01720209895 is the Gaussian gravitational constant
 * (au^{3/2} day^{-1} M☉^{-1/2}; a defining constant of the IAU 1976 system).
 */
export const GAUSSIAN_K = 0.01720209895;
export const G_AU_DAY_MSUN = GAUSSIAN_K * GAUSSIAN_K; // ≈ 2.959122082855911e-4
export const DAYS_PER_JULIAN_YEAR = 365.25;
export const AU_KM = 149_597_870.7;
export const DEG = Math.PI / 180;
