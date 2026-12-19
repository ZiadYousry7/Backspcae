// Expo's default config detects the npm-workspaces monorepo and watches packages/core.
const { getDefaultConfig } = require('expo/metro-config');
module.exports = getDefaultConfig(__dirname);
