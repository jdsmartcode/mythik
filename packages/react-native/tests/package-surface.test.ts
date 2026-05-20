import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const packageJson = JSON.parse(
  readFileSync(resolve(process.cwd(), 'packages/react-native/package.json'), 'utf8'),
) as {
  peerDependencies: Record<string, string>;
};

const readme = readFileSync(resolve(process.cwd(), 'packages/react-native/README.md'), 'utf8');

describe('React Native package surface', () => {
  it('bounds native peer ranges to the tested Expo/RN gate', () => {
    expect(packageJson.peerDependencies.expo).toContain('<55.0.0');
    expect(packageJson.peerDependencies['react-native']).toContain('<0.82.0');
    expect(packageJson.peerDependencies['react-native-reanimated']).toContain('<4.2.0');
    expect(packageJson.peerDependencies['react-native-screens']).toContain('<4.25.0');
    expect(packageJson.peerDependencies['react-native-worklets']).toContain('<0.6.0');
    expect(packageJson.peerDependencies['expo-linear-gradient']).toContain('<16.0.0');
    expect(packageJson.peerDependencies['expo-haptics']).toContain('<16.0.0');
    expect(packageJson.peerDependencies['expo-blur']).toContain('<16.0.0');
  });

  it('documents installing Expo-compatible native peers before the Mythik package', () => {
    const peerInstallIndex = readme.indexOf('npx expo install react-native-svg');
    const workletsIndex = readme.indexOf('react-native-worklets');
    const mythikInstallIndex = readme.indexOf('npm install mythik mythik-react-native');
    const reanimatedPluginIndex = readme.indexOf("plugins: ['react-native-reanimated/plugin']");

    expect(readme).toContain('Expo SDK 52, 53, and 54');
    expect(peerInstallIndex).toBeGreaterThanOrEqual(0);
    expect(workletsIndex).toBeGreaterThan(peerInstallIndex);
    expect(mythikInstallIndex).toBeGreaterThanOrEqual(0);
    expect(peerInstallIndex).toBeLessThan(mythikInstallIndex);
    expect(reanimatedPluginIndex).toBeGreaterThan(mythikInstallIndex);
  });
});
