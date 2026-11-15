# ORBITAL

**An interactive 3D gravitational mechanics laboratory, built around a numerical-methods comparison you can measure.**

ORBITAL is a browser-based N-body simulator with a real Newtonian physics engine, live conservation diagnostics, and an Integrator Lab that runs convergence and long-term stability studies on demand. The orbits are the attraction; the validation is the point.

![Figure-eight three-body choreography with live conservation diagnostics](docs/screenshots/figure-eight.png)

> Live demo: _add your Vercel URL here after deployment_

## What makes it different

N-body sandboxes are common. Most show orbits and stop. ORBITAL treats the simulation as a numerical experiment and reports how wrong it is:

- **Two integrators, compared fairly.** Velocity Verlet (2nd order, symplectic) and classical RK4 (4th order, not symplectic), compared at equal computational work, not equal timestep.
- **Measured convergence order.** Error against the exact Kepler solution, with Δt halved over seven levels. Fitted slopes: **2.00** for Verlet, **4.06** for RK4.
- **Long-term behaviour.** Over 1000 orbits at equal work, Verlet's energy error stays bounded while RK4's drifts by a factor of ten.
- **Diagnostics from the real state.** Every chart is computed from the live simulation arrays. Nothing is decorative.
- **61 automated tests**, including scientific acceptance tests against analytic results.

## Validation results

All figures below are generated from the engine by `npm run study`. The same functions run in the automated tests and in the in-app Integrator Lab.

| | |
|---|---|
| ![Convergence order](docs/figures/convergence.svg) | ![Energy error over 1000 orbits](docs/figures/energy-drift.svg) |
| ![Work-precision](docs/figures/work-precision.svg) | ![Sensitivity to initial conditions](docs/figures/divergence.svg) |

**Convergence order** (eccentric two-body orbit, e = 0.5, error against the exact Kepler solution at t = 1.3 periods):

| Integrator | Theoretical order | Fitted order | Error ratio per halving of Δt |
|---|---|---|---|
| Velocity Verlet | 2 | 2.000 | 4.00 |
| RK4 | 4 | 4.061 | 17.9 → 16.1 |

On the figure-eight three-body orbit (self-convergence against a much finer reference) the fitted orders are 1.998 and 4.19.

**Energy conservation at equal work** (1000 orbits, e = 0.5, 400 force evaluations per orbit for both methods, so RK4 takes steps four times longer):

| Integrator | Peak \|δE\|, first 10% | Peak \|δE\|, last 10% | Peak angular momentum error |
|---|---|---|---|
| Velocity Verlet | 6.59 × 10⁻⁴ | 6.70 × 10⁻⁴ (bounded) | 4.7 × 10⁻¹⁴ (round-off) |
| RK4 | 2.98 × 10⁻³ | 2.99 × 10⁻² (drifting) | 4.7 × 10⁻³ |

**Other checks**

- Time reversibility: integrating 2000 steps forward then 2000 back returns Verlet to its start within 1 × 10⁻¹³; RK4 misses by 4 × 10⁻⁷.
- Figure-eight orbit closes after one period to 3 × 10⁻⁸, limited by the 8 significant digits of the published initial conditions, not by the integrator.
- Solar System: simulated sidereal periods of 87.98 d (Mercury), 365.26 d (Earth) and 4329.7 d (Jupiter), each within 0.1% of Kepler's third law. Earth–Sun distance at J2000 is 0.9833 au, as expected near perihelion.
- Linear momentum is conserved to round-off (< 10⁻¹²) by both integrators, including through inelastic mergers.

## Experiments

| Experiment | What it demonstrates |
|---|---|
| Two-body orbit | Live error against the exact Kepler solution |
| Figure-eight choreography | Chenciner–Montgomery periodic three-body orbit, with a twin system showing its stability |
| Three-body chaos | Burrau's Pythagorean problem; exponential divergence of nearby states; the limits of a fixed timestep |
| Binary star | Barycentric motion and a circumbinary planet on an inclined orbit |
| Solar System | Sun and eight planets from JPL orbital elements at J2000 |
| Escape velocity | Bound, parabolic and hyperbolic trajectories from the same launch point |
| Gravitational slingshot | Energy exchange with a moving planet, viewable in the Sun's frame or the planet's |
| Accretion disc | Up to 49 bodies with inelastic mergers, logged as physical events |

![Integrator Lab](docs/screenshots/integrator-lab.png)

## Physics and numerical methods

**Force.** Pairwise Newtonian gravity with optional Plummer softening ε:

```
a_i = G Σ_{j≠i} m_j (r_j − r_i) / (|r_j − r_i|² + ε²)^(3/2)
U   = −G Σ_{i<j} m_i m_j / sqrt(|r_i − r_j|² + ε²)
```

Each pair is evaluated once and applied with opposite signs, so Newton's third law holds to round-off by construction. The same ε appears in the force and the potential, so F = −∇U holds exactly for the softened system and the energy diagnostic stays meaningful. A test checks this by finite differences.

**Velocity Verlet** (kick–drift–kick). Second order, time-reversible and symplectic. It does not conserve the true energy, but it exactly conserves a nearby "shadow" Hamiltonian H̃ = H + O(Δt²). That is why its energy error oscillates and stays bounded. One force evaluation per step.

**RK4.** Fourth order and far more accurate per step, but not symplectic: no shadow quantity is conserved, and its energy error accumulates. Four force evaluations per step.

**Diagnostics.** Kinetic, potential and total energy, linear momentum, angular momentum and centre of mass. The relative energy error is (E − E₀)/|E₀|, falling back to (E − E₀)/(T₀ + |U₀|) when the system is nearly parabolic and E₀ ≈ 0.

**Fixed timestep.** Rendering banks wall-clock time in an accumulator and spends it in whole steps of exactly Δt. The state after N steps depends only on the initial state, the integrator, Δt and N. A test confirms bit-identical results under different frame chunking.

See [docs/NOTES.md](docs/NOTES.md) for the reasoning behind each design decision.

## Architecture

```
PRESENTATION   React UI · React Three Fiber scene · uPlot charts
               reads simulation state; never mutates physics
RUNTIME        fixed-step loop · diagnostics recorder · trails · event log
PHYSICS CORE   pure TypeScript: state, gravity, integrators, diagnostics,
               Kepler solver, collisions. No DOM, React or Three.js imports.
```

- The physics core runs unchanged in the browser, in Vitest, in the Node study script and in a Web Worker.
- Simulation state lives in `Float64Array`s outside React. The render loop copies positions straight into Three.js objects; readouts and charts poll at 6–10 Hz. Physics never triggers a React render.
- The Integrator Lab runs in a Web Worker so a burst of about a million force evaluations never stalls the 3D view.

```
src/
  physics/      gravity, integrators (verlet, rk4), diagnostics, kepler, collisions, units
  simulation/   runtime (accumulator loop), recorder, trails, presets (8 experiments)
  lab/          convergence and drift studies, shared by tests, CLI and worker
  render/       Scene (bodies, trails, camera rig, grid), Viewport
  ui/           panels, charts, transport, Integrator Lab
  state/        Zustand store (UI state only) and the runtime singleton
tests/
  unit/         forces, diagnostics, Kepler solver, runtime, collisions
  science/      convergence order, long-term conservation, figure-eight, Solar System
scripts/        convergence-study.ts → docs/figures
```

## Getting started

```bash
npm install
npm run dev            # start the app at http://localhost:5173
npm test               # fast unit tests
npm run test:science   # scientific acceptance tests
npm run test:all       # everything (61 tests)
npm run study          # regenerate docs/figures from the engine
npm run build          # type-check and build for production
```

Requires Node 20 or newer.

**Controls.** Drag to orbit, scroll to zoom, right-drag to pan. Click a body to inspect and edit it. Space plays or pauses, `.` advances one step, `R` resets, `F` hides the panels, `L` opens the Integrator Lab. Link to an experiment with a hash, for example `#solar-system`.

## Data sources

- **Planetary elements:** JPL Solar System Dynamics, [Approximate Positions of the Planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html), Table 1 (after Standish & Williams), epoch J2000, mean ecliptic and equinox of J2000.
- **Planetary masses:** IAU 1976 / JPL DE405 Sun-to-planet mass ratios (IERS Conventions 2003, Table 3.1).
- **Figure-eight orbit:** A. Chenciner and R. Montgomery, "A remarkable periodic solution of the three-body problem in the case of equal masses", *Annals of Mathematics* 152 (2000); first found numerically by C. Moore (1993); numerical values after C. Simó.
- **Pythagorean problem:** C. Burrau (1913); V. Szebehely and C. F. Peters (1967).

## Assumptions and limitations

- **Newtonian point masses only.** No general relativity (so no 43″ per century of Mercury's perihelion advance), tides, radiation pressure or extended bodies.
- **Fixed timestep.** Very close encounters are not resolved; the energy error spikes there and the diagnostics show it. Adaptive timesteps were left out on purpose because they break Verlet's symplectic property. Regularisation is future work.
- **Softening changes the physics.** With ε > 0 the system is a modified gravitational system. The Three-body chaos experiment uses ε = 0.05 by default and is therefore not the exact Pythagorean problem.
- **Collisions are perfectly inelastic mergers.** Mass and momentum are conserved; kinetic energy is not. Collision radii in the Accretion disc are inflated so mergers happen on a watchable timescale.
- **The Solar System is an educational approximation, not an ephemeris.** Elements are converted as two-body orbits about the Sun; "Earth" is the Earth–Moon barycentre; no moons, asteroids or Pluto.
- **O(N²) forces.** Comfortable up to roughly 50 bodies. No tree code or GPU acceleration.
- **Displayed sizes are exaggerated** unless true-scale radii is switched on.
- Energy conservation is never exact and stability is not guaranteed for every timestep; the app is designed to show when it fails.

## Possible extensions

- Higher-order symplectic integrators (Yoshida 4th order) and a Wisdom–Holman map for planetary systems
- Regularised close encounters
- Barnes–Hut tree or WebGPU forces for thousands of bodies
- Post-Newtonian correction to reproduce Mercury's perihelion advance
- Importing initial conditions from JPL Horizons

## Tech stack

React 19, TypeScript, Vite, Tailwind CSS, Three.js with React Three Fiber, uPlot, Zustand, Vitest.

## License

MIT
