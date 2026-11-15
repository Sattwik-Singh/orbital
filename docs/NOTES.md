# Design notes: how to explain this project

Short answers to the questions a professor or interviewer is likely to ask, with the evidence in this repository for each.

## Why two integrators, and which is better?

Neither. They are good at different things, and the project measures both sides.

- **RK4** has 4th-order accuracy: halving Δt cuts the error 16 times. For a short, accurate trajectory it is far cheaper per digit (see the work–precision figure).
- **Velocity Verlet** is only 2nd order (halving Δt cuts the error 4 times), but it is *symplectic*. Over long runs its energy error stays bounded, while RK4's grows without limit.

Rule of thumb: short and precise, use a high-order method; long and qualitative (planetary systems, molecular dynamics), use a symplectic one.

## What does "symplectic" mean, without the jargon?

Hamiltonian dynamics preserves volume in phase space (position–momentum space). A symplectic integrator's step is a map that also preserves it. The consequence that matters, from backward error analysis: the numerical trajectory is the *exact* trajectory of a slightly different Hamiltonian, H̃ = H + O(Δt²). Since H̃ is exactly conserved, the true energy H can only wobble by O(Δt²) around it and cannot drift.

Evidence: `tests/science/integrators.test.ts` (T10) checks that Verlet's peak energy error in the last tenth of 1000 orbits is no more than 1.5 times that in the first tenth, and that RK4's has grown more than fivefold.

## Why compare at "equal work" instead of equal timestep?

RK4 evaluates the force four times per step; Verlet once. Force evaluation is the entire cost of an N-body step. Comparing at the same Δt gives RK4 four times the budget. The fair comparison gives both the same number of force evaluations, which means RK4 takes steps four times longer. RK4 still loses on long-term energy even so.

## How do you know the integrators are implemented correctly?

By measuring the convergence order against a problem with an exact solution. The two-body problem reduces to Kepler's equation, M = E − e sin E, which `src/physics/kepler.ts` solves by Newton iteration. Integrate to a fixed final time with Δt, Δt/2, Δt/4…, and plot error against Δt on log–log axes. A correct order-p method gives a straight line of slope p. A bug almost always shows up as slope 1 or a curve. Measured: 2.000 and 4.061.

RK4's last ratio drops below 16 because its error has reached about 10⁻¹², where double-precision round-off takes over. Those points are excluded from the fit; that floor is physics of floating point, not a defect.

## Why a fixed timestep with an accumulator?

If the physics step were tied to the frame time, a 144 Hz monitor and a 30 Hz laptop would compute different trajectories, and results would not be reproducible. Instead the renderer reports elapsed wall time, which is banked and spent in whole steps of exactly Δt. The result after N steps depends only on (initial state, integrator, Δt, N).

Evidence: T20 in `tests/unit/runtime.test.ts` feeds the same total time in different chunks and requires bit-identical state. T21 checks that the loop caps its work per frame and discards the backlog instead of spiralling when the machine cannot keep up.

## Why not an adaptive timestep for close encounters?

Naively changing Δt based on the state destroys Verlet's symplectic and time-reversible properties, which removes the reason for choosing it. Proper solutions exist (time-transformed or regularised schemes) but are beyond this project's scope. So the timestep is fixed, the limitation is documented, and the Three-body chaos experiment shows the failure openly: set softening to zero and the energy error jumps at each close pass.

## What is softening and what does it cost?

Replacing r² with r² + ε² caps the force when two bodies come very close, which keeps a fixed timestep stable. The cost is that it is no longer Newtonian gravity at short range. Two rules keep it honest: the potential energy uses the same ε, so F = −∇U still holds exactly and the energy diagnostic is meaningful (T4 checks this numerically); and ε is always displayed.

## Why does the energy chart not jump when bodies merge?

A merge is perfectly inelastic: mass and momentum are conserved, kinetic energy of relative motion is dissipated. That is a real physical change in E, not a numerical error. The runtime computes the diagnostics before and after each merge, logs the change as an event, and shifts the baseline by exactly that amount. The energy-error curve therefore keeps measuring only the integrator. The momentum-error curve needs no adjustment, and staying at round-off through dozens of mergers is itself a check of the merge code.

## Why is the relative energy error defined with a fallback?

(E − E₀)/|E₀| blows up when E₀ ≈ 0, which is exactly the escape-velocity experiment (a parabolic orbit has zero energy). When |E₀| is less than 1% of T₀ + |U₀|, the error is normalised by T₀ + |U₀| instead, the natural energy scale of the system. The chart legend states which is in use.

## How does the simulation talk to React without being slow?

It mostly does not. Positions live in `Float64Array`s owned by a runtime object outside React. Each animation frame, the render loop advances the physics and copies positions directly into Three.js objects. React state holds only UI choices (selected body, toggles). Readouts and charts poll the runtime at 6–10 Hz. Putting positions in React state would trigger thousands of re-renders per second.

## How was the slingshot set up?

Backwards. The spacecraft is placed at periapsis of a hyperbola about the planet with the speed that corresponds to a chosen excess velocity, and the whole three-body system is integrated *backwards* in time with Verlet. Because Verlet is time-reversible, running forwards from the result reproduces the encounter. The physics lesson is in the frame switch: in the planet's frame the speed in equals the speed out; in the Sun's frame the turn changes the spacecraft's energy.

## Where do the Solar System numbers come from?

JPL's published approximate Keplerian elements at J2000 and IAU/DE405 mass ratios, cited in `src/simulation/presets/data/planetsJ2000.ts`. Elements are converted to position and velocity by solving Kepler's equation, then the system is shifted to its barycentre. Sanity checks: Earth at 0.9833 au on 1 January 2000 (near perihelion), and simulated periods within 0.1% of Kepler's third law. It is not an ephemeris and does not claim to be.

## What would you do next?

A 4th-order symplectic integrator (Yoshida) would combine RK4's order with Verlet's long-term behaviour and is the natural third curve for every plot in the Lab. After that: regularised close encounters, a Barnes–Hut tree for large N, and a post-Newtonian term to recover Mercury's perihelion advance.
