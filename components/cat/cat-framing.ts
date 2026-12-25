/** Where the camera stands and looks. */
export interface CatCamera {
  fov: number;
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  /** Pulls the tall grass on the left of the cat in, away from any text. */
  tuckGrass?: boolean;
}

/** The whole cat with its toys, in a picture of `FULL_BODY_FRAME`. */
export const FULL_BODY: CatCamera = {
  fov: 24,
  position: [1.25, 2.15, 10.6],
  target: [0.1, 1.6, 0],
};

/** Head and shoulders, centered in a picture of any width. */
export const PORTRAIT: CatCamera = {
  fov: 24,
  position: [0.5, 2.3, 6.2],
  target: [0, 1.98, 0],
};

/** The head, in a small square: the same cut as its still image has there. */
export const FACE: CatCamera = { ...PORTRAIT, fov: 20.5 };

/** The cat curled up on the floor, seen from the same distance. */
export const CURLED_UP: CatCamera = {
  fov: 24,
  position: [0.25, 2.1, 6.8],
  target: [-0.55, 0.82, 0],
};

/** Size of the pictures the full body images were cut from. */
export const FULL_BODY_FRAME = { width: 1440, height: 1200 };

/** The heaviest scene of the cat. Turn it off here if phones cannot take it. */
export const HAS_TALL_GRASS = true;

/** The cat in the tall grass, with the left side free for text. */
export const TALL_GRASS: CatCamera = {
  fov: 24,
  position: [-2.3, 2.75, 16],
  target: [-3.05, 2.6, 0],
  tuckGrass: true,
};

/** The cat in the middle of the tall grass, in a picture of any width. */
export const TALL_GRASS_CENTERED: CatCamera = {
  fov: 24,
  position: [0.9, 2.2, 12],
  target: [0, 2, 0],
};

/** The cat and its ball of yarn, about as large as in `PORTRAIT`. */
export const WITH_YARN: CatCamera = {
  fov: 24,
  position: [1, 2.1, 7.6],
  target: [0.15, 1.5, 0],
};

/** The cat going in and out of its box. */
export const WITH_BOX: CatCamera = {
  fov: 24,
  position: [1, 2.1, 8.4],
  target: [-0.4, 1.5, 0],
};
