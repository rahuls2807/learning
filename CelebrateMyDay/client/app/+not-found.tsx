import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '@/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View style={styles.container}>
        <Text style={styles.title}>We couldn't find that page.</Text>

        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Back to CelebrateMyDay</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 20,
    color: palette.ink,
    fontFamily: 'PlayfairDisplay_600SemiBold',
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 14,
    color: palette.accent,
    fontFamily: 'DMSans_600SemiBold',
  },
});
