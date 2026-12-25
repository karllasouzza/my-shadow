import type { CatLook } from "@/shared/profile";
import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { CatCamera } from "./cat-framing";
import { desenhar, vestir } from "./rig/estilo";
import { criarGato } from "./rig/gato";
import { criarSombra } from "./rig/sombra";

/** What the cat is doing. The names are the ones of the animation files. */
export type CatState =
  | "presente"
  | "ouvindo"
  | "pensando"
  | "pesquisando"
  | "dormindo"
  | "espelho"
  | "escutando"
  | "refletindo"
  | "falando"
  | "enrolado"
  | "natureza"
  | "chegada"
  | "cabecada"
  | "coleira"
  | "acorda"
  | "pronto";

export interface CatStage {
  /** The cat and the camera move from where they are to the new state. */
  setState(state: CatState, camera: CatCamera): void;
  /** Changes the coat at once, with the cat in motion. */
  setLook(look?: CatLook): void;
  render(seconds: number): void;
  dispose(): void;
}

/** What the stage uses from the drawing area; the project has no DOM types. */
export interface DrawingArea {
  readonly drawingBufferWidth: number;
  readonly drawingBufferHeight: number;
  readonly UNPACK_FLIP_Y_WEBGL: number;
  readonly UNPACK_ALIGNMENT: number;
  readonly RGBA: number;
  readonly UNSIGNED_BYTE: number;
  pixelStorei(option: number, value: number | boolean): void;
  readPixels(
    x: number,
    y: number,
    width: number,
    height: number,
    format: number,
    type: number,
    pixels: Uint8Array,
  ): void;
  endFrameEXP(): void;
}

/** One cat of several in the same drawing, in points from the top left. */
export interface CatTile {
  look: CatLook;
  x: number;
  y: number;
  size: number;
}

interface CatStageOptions {
  camera: CatCamera;
  state: CatState;
  look?: CatLook;
  /** Color of the shadow on the wall, which only some states show. */
  shadowColor: string;
  /** Pixels of the drawing for each point of the screen. */
  pixelRatio: number;
  /** Draws the same cat once in each place, in a different look. */
  tiles?: readonly CatTile[];
}

/** How fast the camera follows a change, per second. */
const CAMERA_SPEED = 5;
const CHEST = new THREE.Vector3(0, 1.1, 0.3);

async function readModel(module: number): Promise<ArrayBuffer> {
  const asset = await Asset.fromModule(module).downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (Platform.OS === "web") return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

/** This phone has drawn the cat since the app opened. */
let isProven = false;

let models: Promise<ArrayBuffer[]> | null = null;

/** The files stay in memory, so going back to a screen does not read them again. */
function readModels(): Promise<ArrayBuffer[]> {
  models ??= Promise.all([
    readModel(require("@/assets/models/cat.glb")),
    readModel(require("@/assets/models/cat-props.glb")),
  ]).catch((error) => {
    models = null;
    throw error;
  });
  return models;
}

/**
 * expo-gl writes to the log each time an option it does not know is set, and
 * three.js sets two of them for every texture, in every frame.
 */
function silenceUnknownOptions(gl: DrawingArea) {
  if (Platform.OS === "web") return;
  const known = new Set<number>([gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_ALIGNMENT]);
  const pixelStorei = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (option, value) => {
    if (known.has(option)) pixelStorei(option, value);
  };
}

function createRenderer(gl: DrawingArea): THREE.WebGLRenderer {
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  // three.js only needs these from a canvas when it receives the context.
  const canvas = {
    width,
    height,
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: gl as unknown as WebGL2RenderingContext,
  });
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

/**
 * Some phones accept every command and still draw nothing, so the only proof
 * that the cat works is a painted pixel in the middle of its chest.
 */
function isCatVisible(gl: DrawingArea, camera: THREE.Camera): boolean {
  const { x, y } = CHEST.clone().project(camera);
  const pixel = new Uint8Array(4);
  gl.readPixels(
    Math.round(((x + 1) / 2) * gl.drawingBufferWidth),
    Math.round(((y + 1) / 2) * gl.drawingBufferHeight),
    1,
    1,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixel,
  );
  return pixel[3] === 255;
}

/** How far left of the cat the tall grass stays where it was made. */
const TUCK_START = 0.9;
/** How much of the distance beyond `TUCK_START` is left. */
const TUCK = 0.1;
/** How far the plants on the right move out, so they do not hide the cat. */
const SPREAD = 0.4;
/** How tall the front plants on the left stay, below the cat's face. */
const FRONT_HEIGHT = 0.7;

/**
 * Keeps the grass clear of text on the left of the cat, and the cat clear of
 * grass on its right. The rig places each
 * plant again in every frame, so this goes after it.
 */
function tuckGrass(plants: Record<string, THREE.Object3D>) {
  for (const [name, plant] of Object.entries(plants)) {
    if (!plant.visible) continue;
    // The far grass and the ground are one piece each, around the cat.
    if (name === "longe" || name === "chao") plant.scale.x *= 0.6;
    else if (/^(mato|tufo|flor)/.test(name) && plant.position.x < 0) {
      if (plant.position.z > 0) plant.scale.multiplyScalar(FRONT_HEIGHT);
      if (plant.position.x < -TUCK_START) {
        plant.position.x = -TUCK_START + (plant.position.x + TUCK_START) * TUCK;
      }
    } else if (/^(mato|tufo)/.test(name) && plant.position.x > 0) {
      plant.position.x += SPREAD;
    }
  }
}

/** Opens the 3D cat in a drawing area. Throws if this phone cannot draw it. */
export async function createCatStage(
  gl: DrawingArea,
  {
    camera: framing,
    state,
    look,
    shadowColor,
    pixelRatio,
    tiles,
  }: CatStageOptions,
): Promise<CatStage> {
  const [catFile, propsFile] = await readModels();
  // three.js asks for the browser name, which React Native does not have.
  const browser = globalThis.navigator as { userAgent?: string } | undefined;
  if (browser && browser.userAgent === undefined) browser.userAgent = "";

  const loader = new GLTFLoader();
  const [{ scene: cat }, { scene: props }] = await Promise.all([
    loader.parseAsync(catFile, ""),
    loader.parseAsync(propsFile, ""),
  ]);

  silenceUnknownOptions(gl);
  const renderer = createRenderer(gl);
  let shaderFailed = false;
  renderer.debug.onShaderError = () => {
    shaderFailed = true;
  };

  const shadowCat = clone(cat);
  const scene = new THREE.Scene();
  scene.add(cat, props, shadowCat);
  const rig = criarGato(cat, props);
  const shadow = criarSombra(THREE, shadowCat, rig);
  shadowCat.traverse((part) => {
    // The body is drawn first; the eyes keep their light color.
    if (part instanceof THREE.Mesh && part.renderOrder === -2) {
      (part.material as THREE.MeshBasicMaterial).color.set(shadowColor);
    }
  });
  desenhar(THREE, cat, pixelRatio, look);

  // Outlining a toy is the slowest step, so each one waits until it appears.
  const hiddenToys = new Set(Object.values(rig.objetos));
  const paintToys = () => {
    for (const toy of hiddenToys) {
      if (!toy.visible) continue;
      desenhar(THREE, toy, pixelRatio);
      hiddenToys.delete(toy);
    }
  };

  const camera = new THREE.PerspectiveCamera(
    framing.fov,
    tiles ? 1 : gl.drawingBufferWidth / gl.drawingBufferHeight,
    0.1,
    100,
  );
  const target = new THREE.Vector3(...framing.target);
  const nextPosition = new THREE.Vector3(...framing.position);
  const nextTarget = target.clone();
  /** From 0, no movement, to 1, all the way. */
  const moveCamera = (amount: number) => {
    camera.position.lerp(nextPosition, amount);
    camera.lookAt(target.lerp(nextTarget, amount));
    camera.updateMatrixWorld();
  };
  moveCamera(1);
  let isTucked = framing.tuckGrass;

  /** Goes straight to the pose, without the way there. */
  const settle = (pose: CatState) => {
    rig.estado(pose);
    for (let i = 0; i < 60; i++) rig.atualizar(0.05, false);
    // The tail and the ears arrive late, so they need the cat in motion.
    for (let i = 0; i < 45; i++) rig.atualizar(1 / 30);
    // Painted here, the toys of the opening do not delay the first frames.
    paintToys();
    rig.estado(pose);
    for (let i = 0; i < 10; i++) rig.atualizar(0.05, false);
  };

  const dispose = () => {
    scene.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      for (const material of [part.material].flat()) material.dispose();
    });
    renderer.dispose();
  };

  const drawTiles = (places: readonly CatTile[]) => {
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    for (const { look: coat, x, y, size } of places) {
      const place = [
        x * pixelRatio,
        gl.drawingBufferHeight - (y + size) * pixelRatio,
        size * pixelRatio,
        size * pixelRatio,
      ] as const;
      renderer.setViewport(...place);
      renderer.setScissor(...place);
      vestir(cat, coat);
      renderer.render(scene, camera);
    }
  };

  if (!isProven) {
    settle("presente");
    renderer.render(scene, camera);
    if (shaderFailed || !isCatVisible(gl, camera)) {
      dispose();
      throw new Error("The 3D cat was not drawn");
    }
    isProven = true;
  }

  settle(state);

  return {
    setState(next, { position, target: point, tuckGrass: tucked }) {
      isTucked = tucked;
      rig.estado(next);
      nextPosition.set(...position);
      nextTarget.set(...point);
    },
    setLook(next) {
      vestir(cat, next);
    },
    render(seconds) {
      rig.atualizar(seconds);
      if (isTucked) tuckGrass(rig.objetos);
      shadow.atualizar(seconds);
      paintToys();
      moveCamera(1 - Math.exp(-seconds * CAMERA_SPEED));
      if (tiles) drawTiles(tiles);
      else renderer.render(scene, camera);
      gl.endFrameEXP();
    },
    dispose,
  };
}
