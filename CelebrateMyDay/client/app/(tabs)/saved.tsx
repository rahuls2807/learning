import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ListingCard } from '@/components/ListingCard';
import { useApp } from '@/context/AppContext';
import { apiRequest, Listing } from '@/lib/api';
import { palette, radius } from '@/theme';

export default function SavedScreen() {
  const { width } = useWindowDimensions();
  const { account, token, favorites, toggleFavorite, setNotice } = useApp();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const cardWidth = width < 660 ? '100%' : width < 1040 ? '48.5%' : '31.8%';

  useFocusEffect(useCallback(() => {
    let active = true;
    async function loadSaved() {
      if (!account || !token) {
        setListings([]);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const allListings = await apiRequest<Listing[]>('/api/listings', token);
        if (active) setListings(allListings.filter(listing => favorites.includes(listing.id)));
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Saved services could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSaved();
    return () => { active = false; };
  }, [account, favorites, token]));

  async function removeFavorite(listingId: number) {
    try {
      await toggleFavorite(listingId);
      setListings(current => current.filter(listing => listing.id !== listingId));
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : 'Could not update your saved services.');
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.shell}>
        <View style={styles.headingRow}>
          <View>
            <Text style={styles.eyebrow}>YOUR SHORTLIST</Text>
            <Text style={styles.title}>Saved for the big day</Text>
            <Text style={styles.subtitle}>Your favourites sync across your web and mobile app.</Text>
          </View>
          <View style={styles.count}><Ionicons name="heart" size={16} color={palette.accent} /><Text style={styles.countText}>{favorites.length}</Text></View>
        </View>

        {!account ? (
          <View style={styles.empty}>
            <Ionicons name="heart-outline" size={34} color={palette.gold} />
            <Text style={styles.emptyTitle}>Keep your favourites together</Text>
            <Text style={styles.emptyText}>Sign in to save services and see your shortlist on every device.</Text>
            <Pressable onPress={() => router.navigate('/(tabs)/account')} style={styles.button}>
              <Text style={styles.buttonText}>Sign in or create an account</Text>
            </Pressable>
          </View>
        ) : loading ? (
          <ActivityIndicator size="large" color={palette.accent} style={{ marginTop: 40 }} />
        ) : error ? (
          <View style={styles.empty}><Text style={styles.emptyTitle}>Couldn't load saved services</Text><Text style={styles.emptyText}>{error}</Text></View>
        ) : listings.length ? (
          <View style={styles.grid}>
            {listings.map(listing => (
              <ListingCard
                key={listing.id}
                listing={listing}
                saved
                width={cardWidth}
                onOpen={listing => router.push({
                  pathname: '/(tabs)/index',
                  params: { listingId: String(listing.id), city: listing.city },
                })}
                onToggleFavorite={id => { void removeFavorite(id); }}
              />
            ))}
          </View>
        ) : (
          <View style={styles.empty}>
            <Ionicons name="sparkles-outline" size={32} color={palette.gold} />
            <Text style={styles.emptyTitle}>Your shortlist starts here</Text>
            <Text style={styles.emptyText}>Save a venue or service while you browse and it will appear here on all your devices.</Text>
            <Pressable onPress={() => router.navigate('/(tabs)')} style={styles.button}>
              <Text style={styles.buttonText}>Explore services</Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.paper },
  content: { alignItems: 'center', paddingBottom: 40 },
  shell: { width: '100%', maxWidth: 1200, paddingHorizontal: 22, paddingTop: 34 },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 23 },
  eyebrow: { color: palette.muted, fontFamily: 'DMSans_700Bold', fontSize: 9, letterSpacing: 1.4 },
  title: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 30, marginTop: 7 },
  subtitle: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 13, marginTop: 6 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 9, backgroundColor: palette.accentLight },
  countText: { color: palette.accent, fontFamily: 'DMSans_700Bold', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', width: '100%' },
  empty: { width: '100%', minHeight: 280, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: radius.large, alignItems: 'center', justifyContent: 'center', padding: 28 },
  emptyTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 23, marginTop: 12, textAlign: 'center' },
  emptyText: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 13, marginTop: 8, maxWidth: 430, textAlign: 'center', lineHeight: 20 },
  button: { borderRadius: 12, backgroundColor: palette.accent, paddingHorizontal: 18, paddingVertical: 13, marginTop: 20 },
  buttonText: { color: '#FFF', fontFamily: 'DMSans_700Bold', fontSize: 12 },
});
