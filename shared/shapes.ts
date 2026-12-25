/** What stands for a prop when a body runs into it, by hand, where the boxes of its table are too coarse to run past: they come from a grid of a few cells.
 *  Each is x0, y0, z0, x1, y1, z1 at size 1, a seventh number turns it about its middle. Five numbers are an upright cylinder: x, y0, z, r, y1. */
export const SHAPES: Record<string, readonly (readonly number[])[]> = {
  // Mast and plate, body, engine, roof, gas bottle.
  forklift: [[-0.66, 0, -0.88, 0.66, 1.2, -0.6], [-0.46, 1.2, -0.86, 0.46, 2.54, -0.6], [-0.72, 0, -0.6, 0.72, 1.02, 0.12], [-0.7, 0, 0.12, 0.7, 1.4, 1.75], [-0.45, 0, 1.75, 0.45, 1.35, 1.98], [-0.64, 2.36, -0.6, 0.64, 2.54, 1.16], [-0.4, 1.4, 1.22, 0.4, 1.8, 1.74]],
  // Load, cab, what is between them.
  truck: [[-1.35, 0, -3.36, 1.35, 3.35, 1.1], [-1.1, 0, 1.1, 1.1, 2.1, 1.6], [-1.3, 0, 1.6, 1.3, 2.95, 3.1], [-1.28, 0, 3.1, 1.28, 1.9, 3.46]],
  genset: [[-0.38, 0.4, -1.58, 0.38, 1.4, 0.42], [-0.59, 0, -1.1, 0.59, 0.75, -0.2], [-0.1, 0.45, 0.42, 0.1, 0.62, 1.58]],
  // Only the pump, low enough to step on, and its handle: the forks lie flat.
  palletjack: [[0.45, 0, -0.19, 0.78, 0.31, 0.19], [0.62, 0.31, -0.1, 0.8, 1.15, 0.1]],
  // The cradle one can step on, and the blades.
  propeller: [[-1, 0, -0.5, 1, 0.23, 0.6], [-1.32, 0.23, -0.16, 1.32, 2.9, 0.4]],
  // Eight sides: a cross and the two slabs that cut its corners.
  furnace: [[-2.28, 0, -1.65, 2.28, 4.4, 1.05, 0.0001], [-1.72, 0, -2.22, 1.72, 4.4, 1.62, 0.0001], [-2.57, 0, -0.69, 2.57, 4.4, 0.09, 0.7854], [-2.57, 0, -0.69, 2.57, 4.4, 0.09, -0.7854]],
  // Boulders, in layers: they get narrower toward the top.
  rock_a: [[-1.11, 0, -0.84, 1.09, 0.7, 0.84, 2.07], [-0.89, 0.7, -0.88, 1.03, 1.1, 0.96, 2.14], [-0.61, 1.1, -0.76, 1.01, 1.66, 0.84, 0.55]],
  rock_b: [[-1.04, 0, -0.88, 1.1, 0.7, 1.04, 0.93], [-0.49, 0, -1.36, 0.49, 0.7, -0.51, 2.35], [-0.99, 0.7, -0.89, 1.07, 1.02, 0.85, 0.95], [-0.98, 1.02, -0.61, 0.44, 1.26, 0.88, 2.3]],
  rock_c: [[-1.17, 0, -0.48, 1.01, 0.66, 0.49, -0.04], [0.65, 0, -0.58, 1.11, 0.52, 0.04, 1.41], [-1.24, 0, -0.37, -0.18, 0.6, 0.41, 2.19]],
  log: [[-0.6, 0, -0.3, 2.02, 1, 0.12, -0.06], [-1.4, 0, -0.31, -0.5, 0.78, 0.13, -0.06], [-2, 0, -0.06, -0.72, 0.9, 0.37, 0.37]],
  // The motor and what stands on it: the bar to push it by is too thin to stop at.
  sb_compressor: [[-0.3, 0, -0.5, 0.3, 0.71, 0.84], [-0.18, 0.71, -0.24, 0.3, 1.06, 0.6]],
  // Low enough to run over.
  sb_bunk: [[-0.94, 0, -0.38, 0.94, 0.47, 0.38]],
  // Carriage, wheels, barrel.
  cannon: [[-0.3, 0, -0.66, 0.3, 0.7, 0.72], [-0.46, 0, -0.66, 0.46, 0.3, 0.62], [-0.15, 0.44, 0.72, 0.15, 0.775, 1.6]],
  sb_boat: [[-1.2, 0, -0.74, 1.15, 0.8, 0.74], [-1.8, 0, -0.48, 1.75, 0.86, 0.48], [-2.15, 0, -0.18, 2.18, 0.92, 0.18]],
}
