import {
  type DeviceProfile,
  type DeviceTier,
  getDeviceLimits,
  getRecommendedConfig,
} from "@/shared/device";

export function deviceProfile(
  tier: DeviceTier,
  overrides: Partial<DeviceProfile> = {},
): DeviceProfile {
  return {
    totalRAM: 8,
    availableRAM: 6,
    cpuCores: 8,
    hasGPU: false,
    gpuBackend: "none",
    platform: "Android",
    tier,
    recommended: getRecommendedConfig(tier),
    limits: getDeviceLimits(tier),
    memoryPressure: "low",
    ...overrides,
  };
}
