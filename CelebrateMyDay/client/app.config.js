const isProduction = process.env.APP_VARIANT === 'production';

if (['preview', 'production'].includes(process.env.APP_VARIANT) && !process.env.EXPO_PUBLIC_API_URL) {
  throw new Error('Set EXPO_PUBLIC_API_URL to a backend address reachable by users before building a mobile app.');
}

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    usesCleartextTraffic: !isProduction,
  },
  ios: {
    ...config.ios,
    infoPlist: {
      ...config.ios?.infoPlist,
      NSLocalNetworkUsageDescription: 'Connect to your CelebrateMyDay development API on your local network.',
      NSAppTransportSecurity: {
        ...config.ios?.infoPlist?.NSAppTransportSecurity,
        NSAllowsLocalNetworking: !isProduction,
      },
    },
  },
});
