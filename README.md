# My Shadow - Private Reflection Journal

A local-first, privacy-preserving reflection and analysis application built with React Native, Expo, and local AI inference. All data remains on device with encrypted storage. No cloud sync. The only text that can leave the device is a web search query, sent to DuckDuckGo after you see it and allow it, one search at a time.

## Get started

### Prerequisites

- **Node.js 18+** or **Bun** (recommended for testing)
- **Android development environment** (v1 target platform)
- **iOS development environment** (optional, deferred for v1)
- **8GB+ RAM** recommended for model download and compilation

### 1. Install dependencies

```bash
npm install
```

### 2. llama.rn Setup

This app uses **llama.rn** for local GGUF model inference. After installing dependencies, download the native artifacts:

```bash
node ./node_modules/llama.rn/install/download-native-artifacts.js
```

### 3. Start the app

```bash
npx expo start
```

In the output, you'll find options to open the app in a:

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

### 4. Build and run on Android (recommended)

```bash
npx expo run:android
```

This builds a development APK with all native modules (llama.rn, MMKV, etc.) included.

## llama.rn Configuration

### Android Build Requirements

- **Android SDK 34+** (compileSdkVersion)
- **NDK 26+** (for native C++ compilation)
- **CMake 3.22+**
- **C++20 support** (enabled via `forceCxx20` in plugin config)

### ProGuard Rules

If using ProGuard/R8 minification, rules are automatically applied via the `expo-build-properties` plugin in `app.json`:

```json
{
  "android": {
    "proguardRules": "-keep class com.rnllama.** { *; }\n-keep class org.apache.commons.** { *; }"
  }
}
```

### Model Files

The app downloads GGUF-formatted models at runtime. Supported models:

| Model ID          | Description          | Size   |
| ----------------- | -------------------- | ------ |
| `qwen2.5-0.5b-q4` | Qwen 2.5 0.5B Q4_K_M | ~42MB  |
| `qwen2.5-1.5b-q4` | Qwen 2.5 1.5B Q4_K_M | ~120MB |
| `qwen2.5-3b-q4`   | Qwen 2.5 3B Q4_K_M   | ~200MB |

Models are selected based on available device RAM (60% budget).

### Embedding Models

The app uses `llama.rn` for both LLM inference and vector embeddings (unified architecture). Embedding generation via GGUF model (multi-qa-MiniLM-L6-cos-v1).

## Chat Storage

Conversations are stored in an MMKV file encrypted with AES-256 (`database/chat`). The key is generated on the device and kept in the Android Keystore / iOS Keychain through `expo-secure-store`; it is never backed up or moved to another device. Conversations saved in plain text by earlier versions are migrated on first launch and then erased from the old file.

If the key cannot be read, the app shows a warning and keeps new conversations in memory only. It never falls back to unencrypted storage. The web build has no secure storage, so conversations are not saved there.

## On-device AI

The `shared/ai` modules run the models on the phone. Settings are chosen when a model loads, from the memory that is free at that moment and the phone's processor, and each conversation keeps what the model has already read, so that a new message does not make it read everything again.

- [Architecture](docs/ARCHITECTURE.md)
- [How the settings adapt to the phone](docs/DEVICE-ADAPTABILITY.md)
- [Measuring performance on a phone](docs/PERFORMANCE.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Dependencies

### Core

| Dependency | Version | Purpose                    |
| ---------- | ------- | -------------------------- |
| llama.rn   | 0.13.0  | Local GGUF model inference |

| react-native-mmkv | ^4.3.1 | Encrypted key-value storage |
| expo-secure-store | ~15.0.8 | Secure credential storage |
| expo-local-authentication | ~17.0.8 | Biometric authentication |

### UI & Framework

| Dependency     | Version  | Purpose                      |
| -------------- | -------- | ---------------------------- |
| expo           | ~54.0.33 | Cross-platform runtime       |
| expo-router    | ~6.0.23  | File-based routing           |
| react-native   | 0.81.5   | Native UI framework          |
| nativewind     | ^4.2.3   | Tailwind CSS for RN          |
| @rn-primitives | ^1.4.0   | UI component building blocks |

### Testing

| Dependency                    | Version | Purpose           |
| ----------------------------- | ------- | ----------------- |
| jest                          | ^30.3.0 | Test runner       |
| @testing-library/react-native | ^13.3.3 | Component testing |

> Note: Test suite also supports Bun (`bun test`) for faster execution.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
