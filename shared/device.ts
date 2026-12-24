import {
  getAvailableMemory,
  getCpuMaxFrequencies,
} from "@/modules/ai-native";
import { getBackendDevicesInfo } from "llama.rn";
import { Platform } from "react-native";
import DeviceInfoModule from "react-native-device-info";

const GB = 1024 ** 3;

export interface Device {
  /** Memory a model may take at most, in bytes: total minus the system's share. */
  usableMemory: number;
  /** Memory free right now, in bytes; null when Android does not report it. */
  availableMemory: number | null;
  /** Maximum frequency of each core in kHz; empty when unknown. */
  cpuFrequencies: number[];
  hasGPU: boolean;
  isIOS: boolean;
}

/** llama.rn only loads its OpenCL library on processors that support it. */
async function hasOpenCL(): Promise<boolean> {
  const devices = await getBackendDevicesInfo();
  return devices.some((device) => device.deviceName.startsWith("GPUOpenCL"));
}

export async function readDevice(): Promise<Device> {
  const totalMemory = await DeviceInfoModule.getTotalMemory();
  const systemShare = (totalMemory > 6 * GB ? 0.8 : 1.2) * GB;
  const usableMemory = Math.max(0, totalMemory - systemShare);
  const isIOS = Platform.OS === "ios";

  return {
    usableMemory,
    // iOS has no equivalent of MemAvailable
    availableMemory: isIOS ? usableMemory : getAvailableMemory(),
    cpuFrequencies: getCpuMaxFrequencies(),
    hasGPU: isIOS || (await hasOpenCL()),
    isIOS,
  };
}
