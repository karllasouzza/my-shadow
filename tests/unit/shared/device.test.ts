import { detectDevice, getRecommendedConfig } from "@/shared/device";
import { GB, native } from "@/tests/helpers/native";
import { beforeEach, describe, expect, it } from "bun:test";

function setDevice(os: "ios" | "android", totalGB: number, usedGB: number) {
  Object.assign(native.device, {
    os,
    totalMemory: totalGB * GB,
    usedMemory: usedGB * GB,
  });
}

describe("detectDevice", () => {
  beforeEach(native.reset);

  it("identifica iOS com GPU Metal", async () => {
    setDevice("ios", 8, 2);
    expect(await detectDevice()).toMatchObject({
      platform: "iOS",
      hasGPU: true,
      gpuBackend: "Metal",
      tier: "high",
    });
  });

  it("usa OpenCL em Android de marca com GPU conhecida", async () => {
    setDevice("android", 12, 2);
    native.device.brand = "samsung";
    expect(await detectDevice()).toMatchObject({
      hasGPU: true,
      gpuBackend: "OpenCL",
      tier: "high",
    });
  });

  it("identifica Android sem GPU, no máximo tier mid", async () => {
    setDevice("android", 12, 2);
    expect(await detectDevice()).toMatchObject({
      platform: "Android",
      hasGPU: false,
      gpuBackend: "none",
      tier: "mid",
    });
  });

  it("classifica aparelho com menos de 4 GB como low", async () => {
    setDevice("android", 3, 1);
    expect((await detectDevice()).tier).toBe("low");
  });

  it("reserva memória para o sistema", async () => {
    setDevice("android", 8, 2);
    const { availableRAM } = await detectDevice();
    expect(availableRAM).toBeGreaterThan(0);
    expect(availableRAM).toBeLessThan(6);
  });

  it("nunca informa memória disponível negativa", async () => {
    setDevice("android", 4, 4);
    expect((await detectDevice()).availableRAM).toBe(0);
  });
});

describe("getRecommendedConfig", () => {
  it("aumenta o contexto conforme o tier", () => {
    expect(getRecommendedConfig("low").n_ctx).toBe(1024);
    expect(getRecommendedConfig("mid").n_ctx).toBe(2048);
    expect(getRecommendedConfig("high").n_ctx).toBe(4096);
  });

  it("usa só CPU no tier low", () => {
    expect(getRecommendedConfig("low").n_gpu_layers).toBe(0);
  });
});
