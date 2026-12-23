import { aiInfo, aiWarn } from "@/shared/ai/log";
import { Platform } from "react-native";
import DeviceInfoModule from "react-native-device-info";

export type DeviceTier = "low" | "mid" | "high";
export type MemoryPressure = "low" | "medium" | "high";

export interface DeviceProfile {
  totalRAM: number;
  availableRAM: number;
  cpuCores: number;
  hasGPU: boolean;
  gpuBackend: "Metal" | "OpenCL" | "Vulkan" | "none";
  gpuModel?: string;
  platform: "iOS" | "Android";
  tier: DeviceTier;
  recommended: {
    n_ctx: number;
    n_batch: number;
    n_threads: number;
    n_gpu_layers: number;
    maxModelSize: number;
    enableFlashAttention: boolean;
    enableThinking: boolean;
  };
  limits: {
    maxConcurrentModels: number;
    maxContextWindow: number;
    warningThreshold: number;
  };
  memoryPressure: MemoryPressure;
}

const GB = 1024 ** 3;

interface MemorySample {
  timestamp: number;
  available: number;
}

class MemoryMonitor {
  private samples: MemorySample[] = [];
  private maxSamples = 10;

  addSample(available: number): void {
    this.samples.push({ timestamp: Date.now(), available });
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  getAverageAvailable(): number {
    if (this.samples.length === 0) return 0;
    const sum = this.samples.reduce((acc, s) => acc + s.available, 0);
    return sum / this.samples.length;
  }

  getMinAvailable(): number {
    if (this.samples.length === 0) return 0;
    return Math.min(...this.samples.map((s) => s.available));
  }

  getMemoryPressure(): MemoryPressure {
    const avg = this.getAverageAvailable();
    const min = this.getMinAvailable();
    if (avg < 2 || min < 1) return "high";
    if (avg < 4 || min < 2) return "medium";
    return "low";
  }
}

const memoryMonitor = new MemoryMonitor();

function calculateDeviceTier(
  totalRAM: number,
  cpuCores: number,
  hasGPU: boolean,
): DeviceTier {
  if (totalRAM >= 8 && cpuCores >= 6 && hasGPU) return "high";
  if (totalRAM >= 4 && cpuCores >= 4) return "mid";
  return "low";
}

function getRecommendedConfig(
  tier: DeviceTier,
): DeviceProfile["recommended"] {
  switch (tier) {
    case "high":
      return {
        n_ctx: 4096,
        n_batch: 512,
        n_threads: 8,
        n_gpu_layers: 99,
        maxModelSize: 4 * 1024 ** 3,
        enableFlashAttention: true,
        enableThinking: true,
      };
    case "mid":
      return {
        n_ctx: 2048,
        n_batch: 256,
        n_threads: 4,
        n_gpu_layers: 99,
        maxModelSize: 2 * 1024 ** 3,
        enableFlashAttention: true,
        enableThinking: false,
      };
    case "low":
      return {
        n_ctx: 1024,
        n_batch: 128,
        n_threads: 2,
        n_gpu_layers: 0,
        maxModelSize: 1 * 1024 ** 3,
        enableFlashAttention: false,
        enableThinking: false,
      };
  }
}

function getDeviceLimits(tier: DeviceTier): DeviceProfile["limits"] {
  switch (tier) {
    case "high":
      return {
        maxConcurrentModels: 2,
        maxContextWindow: 8192,
        warningThreshold: 80,
      };
    case "mid":
      return {
        maxConcurrentModels: 1,
        maxContextWindow: 4096,
        warningThreshold: 70,
      };
    case "low":
      return {
        maxConcurrentModels: 1,
        maxContextWindow: 2048,
        warningThreshold: 60,
      };
  }
}

function calculateDynamicBuffer(
  totalGB: number,
  pressure: MemoryPressure,
): number {
  const baseBuffer = totalGB > 8 ? 0.8 : totalGB > 6 ? 1.0 : 1.5;
  const multiplier = { low: 0.8, medium: 1.0, high: 1.3 };
  return baseBuffer * multiplier[pressure];
}

export { getRecommendedConfig, getDeviceLimits };

/**
 * Estimate CPU cores using device heuristics.
 * Falls back to sensible defaults based on RAM and device tier.
 * For precise detection, implement a native module using sysconf(_SC_NPROCESSORS_ONLN) [[44]]
 */
async function detectCPUCores(): Promise<number> {
  try {
    // Try to infer from supported ABIs (64-bit devices typically have more cores)
    const abis = await DeviceInfoModule.supportedAbis().catch(() => []);
    const has64Bit = abis.some(
      (abi: string) => abi.includes("arm64") || abi.includes("x86_64"),
    );

    // Get RAM as a strong indicator of device tier
    const totalMemory = await DeviceInfoModule.getTotalMemory().catch(
      () => 4 * GB,
    );
    const totalGB = totalMemory / GB;

    // Heuristic mapping based on device specifications
    if (Platform.OS === "ios") {
      // iOS devices: A-series chips have predictable core counts
      const deviceId = DeviceInfoModule.getDeviceId(); // e.g., "iPhone15,2"
      if (
        deviceId.includes("iPhone14") ||
        deviceId.includes("iPhone15") ||
        deviceId.includes("iPhone16")
      ) {
        return 6; // A15/A16/A17: 6 cores (2 performance + 4 efficiency)
      } else if (
        deviceId.includes("iPhone13") ||
        deviceId.includes("iPhone12")
      ) {
        return 6; // A14/A15: 6 cores
      } else if (
        deviceId.includes("iPhone11") ||
        deviceId.includes("iPhone10")
      ) {
        return 6; // A12/A13: 6 cores
      }
      // Fallback for older iOS or unknown models
      return has64Bit ? 6 : 4;
    } else {
      // Android: Use RAM + ABI heuristics
      if (totalGB >= 8 && has64Bit) return 8; // Flagship: 8 cores typical
      if (totalGB >= 6 && has64Bit) return 6; // Upper mid-range: 6-8 cores
      if (totalGB >= 4 && has64Bit) return 4; // Mid-range: 4-6 cores
      if (totalGB >= 4) return 4; // Mid-range 32-bit: 4 cores
      return 4; // Budget: conservative default
    }
  } catch (err) {
    aiWarn("DEVICE:cpu-detect:error", `error=${(err as Error)?.message}`);
    return 4; // Safe fallback
  }
}

/**
 * Detect if device has an OpenCL-capable GPU (Android only).
 * Supports Qualcomm Adreno 700+ series.
 */
async function detectAndroidGPU(): Promise<{
  hasGPU: boolean;
  gpuModel?: string;
}> {
  try {
    const device = await DeviceInfoModule.getModel();
    const brand = await DeviceInfoModule.getBrand();
    const systemVersion = await DeviceInfoModule.getSystemVersion();

    aiInfo("DEVICE:gpu-detect:android", `device=${device} brand=${brand}`, {
      device,
      brand,
      systemVersion,
    });

    const premiumBrands = [
      "samsung",
      "google",
      "oneplus",
      "xiaomi",
      "oppo",
      "realme",
    ];
    const isFlagship =
      premiumBrands.some((b) => brand?.toLowerCase()?.includes(b)) &&
      !device?.toLowerCase()?.includes("mid") &&
      !device?.toLowerCase()?.includes("budget") &&
      !device?.toLowerCase()?.includes("entry");

    if (isFlagship) {
      const snapdragonMatch = device?.match(/snapdragon|sd\s*8|sd\s*7/i);
      if (snapdragonMatch) {
        return { hasGPU: true, gpuModel: "Adreno (Snapdragon)" };
      }
      return { hasGPU: true, gpuModel: "Adreno (estimated)" };
    }

    return { hasGPU: false };
  } catch (err) {
    aiInfo(
      "DEVICE:gpu-detect:android:error",
      `error=${(err as Error)?.message}`,
    );
    return { hasGPU: false };
  }
}

export async function detectDevice(): Promise<DeviceProfile> {
  const [total, used, cpuCores] = await Promise.all([
    DeviceInfoModule.getTotalMemory().catch(() => 4 * GB),
    DeviceInfoModule.getUsedMemory().catch(() => 0),
    detectCPUCores(),
  ]);

  const isIOS = Platform.OS === "ios";
  const totalGB = total / GB;
  const rawAvailable = (total - used) / GB;

  memoryMonitor.addSample(rawAvailable);
  const pressure = memoryMonitor.getMemoryPressure();
  const buffer = calculateDynamicBuffer(totalGB, pressure);
  const availableRAM = Math.max(0, rawAvailable - buffer);

  let gpuBackend: "Metal" | "OpenCL" | "Vulkan" | "none" = "none";
  let hasGPU = false;
  let gpuModel: string | undefined;

  if (isIOS) {
    hasGPU = true;
    gpuBackend = "Metal";
    gpuModel = "Metal";
  } else {
    const androidGPU = await detectAndroidGPU();
    hasGPU = androidGPU.hasGPU;
    gpuModel = androidGPU.gpuModel;
    if (hasGPU) {
      gpuBackend = "OpenCL";
    }
  }

  const tier = calculateDeviceTier(totalGB, cpuCores, hasGPU);
  const recommended = getRecommendedConfig(tier);
  const limits = getDeviceLimits(tier);

  const profile: DeviceProfile = {
    totalRAM: totalGB,
    availableRAM,
    cpuCores,
    hasGPU,
    gpuBackend,
    gpuModel,
    platform: isIOS ? "iOS" : "Android",
    tier,
    recommended,
    limits,
    memoryPressure: pressure,
  };

  aiInfo(
    "DEVICE:detect",
    `platform=${profile.platform} tier=${tier} gpu=${hasGPU} cores=${cpuCores}`,
    { device: profile },
  );

  return profile;
}
