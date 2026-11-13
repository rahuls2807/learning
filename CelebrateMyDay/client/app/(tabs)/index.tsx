import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { ListingCard } from '@/components/ListingCard';
import { useApp } from '@/context/AppContext';
import { apiRequest, categories, formatPrice, Listing } from '@/lib/api';
import { palette, radius } from '@/theme';

const HERO_IMAGE = 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=2000&q=85';

export default function DiscoverScreen() {
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ listingId?: string; city?: string }>();
  const { account, token, favorites, toggleFavorite, setNotice } = useApp();
  const [listings, setListings] = useState<Listing[]>([]);
  const [category, setCategory] = useState('All');
  const [city, setCity] = useState('Jaipur');
  const [guestCount, setGuestCount] = useState('');
  const [maxPrice, setMaxPrice] = useState(0);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState<'Guest favourites' | 'Price: low to high' | 'Top rated'>('Guest favourites');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Listing | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [eventDate, setEventDate] = useState('');
  const [bookingGuests, setBookingGuests] = useState('100');
  const [bookingMessage, setBookingMessage] = useState('');
  const [bookingError, setBookingError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadListings() {
      setLoading(true);
      setError('');
      const query = new URLSearchParams();
      if (category !== 'All') query.set('category', category);
      if (city.trim()) query.set('city', city.trim());
      if (guestCount) query.set('guests', guestCount);
      if (maxPrice) query.set('maxPrice', String(maxPrice));
      if (verifiedOnly) query.set('verifiedOnly', 'true');
      try {
        const result = await apiRequest<Listing[]>(`/api/listings?${query.toString()}`, token);
        if (active) setListings(result);
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Listings could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadListings();
    return () => { active = false; };
  }, [category, city, guestCount, maxPrice, token, verifiedOnly]);

  const sortedListings = useMemo(() => {
    const result = [...listings];
    if (sort === 'Price: low to high') result.sort((left, right) => left.price - right.price);
    if (sort === 'Top rated') result.sort((left, right) => right.rating - left.rating);
    return result;
  }, [listings, sort]);
  const cardWidth = width < 660 ? '100%' : width < 1040 ? '48.5%' : '31.8%';

  useEffect(() => {
    if (params.city) setCity(params.city);
    if (params.listingId) setCategory('All');
  }, [params.city, params.listingId]);

  useEffect(() => {
    if (loading || !params.listingId) return;
    const listing = listings.find(item => item.id === Number(params.listingId));
    if (listing) setSelected(listing);
  }, [listings, loading, params.listingId]);

  async function handleToggleFavorite(listingId: number) {
    if (!account) {
      setNotice('Sign in to save favourites across your devices.');
      router.navigate('/(tabs)/account');
      return;
    }
    try {
      await toggleFavorite(listingId);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : 'Could not update saved services.');
    }
  }

  function requestBooking() {
    if (!selected) return;
    if (!account) {
      setNotice('Sign in or create a client account to request a booking.');
      setSelected(null);
      router.navigate('/(tabs)/account');
      return;
    }
    if (account.role !== 'Client') {
      setNotice('Booking requests are available from a client account.');
      return;
    }
    setBookingError('');
    setEventDate(new Date().toISOString().slice(0, 10));
    setBookingOpen(true);
  }

  async function submitBooking() {
    if (!selected) return;
    try {
      await apiRequest('/api/bookings', token, {
        method: 'POST',
        body: JSON.stringify({
          listingId: selected.id,
          eventDate,
          guestCount: Number(bookingGuests),
          message: bookingMessage,
        }),
      });
      setBookingOpen(false);
      setSelected(null);
      setBookingMessage('');
      setNotice('Your booking request has been sent to the provider.');
    } catch (reason) {
      setBookingError(reason instanceof Error ? reason.message : 'Could not send this request.');
    }
  }

  function cycleSort() {
    setSort(current => current === 'Guest favourites'
      ? 'Price: low to high'
      : current === 'Price: low to high' ? 'Top rated' : 'Guest favourites');
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
      <View style={styles.shell}>
        <View style={styles.topbar}>
          <Pressable style={styles.brand} onPress={() => { setCategory('All'); setCity('Jaipur'); }}>
            <View style={styles.brandMark}><Ionicons name="sparkles" size={18} color="#FFF8ED" /></View>
            <Text style={styles.brandName}>celebrate<Text style={styles.brandAccent}>myday</Text></Text>
          </Pressable>
          <View style={styles.topActions}>
            <Pressable onPress={() => router.navigate('/(tabs)/account')} style={styles.hostButton}>
              <Text style={styles.hostButtonText}>{account?.role === 'Provider' ? 'Provider space' : 'List your business'}</Text>
              <Ionicons name="arrow-forward" size={15} color={palette.accent} />
            </Pressable>
            <Pressable onPress={() => router.navigate('/(tabs)/account')} style={styles.accountButton} accessibilityLabel="Open account">
              <Ionicons name="menu" size={18} color={palette.ink} />
              <View style={styles.avatar}><Text style={styles.avatarText}>{account?.name.slice(0, 1).toUpperCase() ?? 'C'}</Text></View>
            </Pressable>
          </View>
        </View>

        <ImageBackground source={{ uri: HERO_IMAGE }} imageStyle={styles.heroImage} style={styles.hero}>
          <LinearGradient colors={['rgba(24,43,35,0.16)', 'rgba(24,43,35,0.82)']} style={StyleSheet.absoluteFill} />
          <View style={styles.heroCopy}>
            <Text style={styles.heroEyebrow}>✳  THE BIG DAY, BEAUTIFULLY SORTED</Text>
            <Text style={styles.heroTitle}>Make room for{'\n'}your kind of <Text style={styles.heroEmphasis}>celebration.</Text></Text>
            <Text style={styles.heroDescription}>Find the place, the people, and the little details that make it yours.</Text>
          </View>
          <View style={styles.searchPanel}>
            <View style={styles.searchField}>
              <Ionicons name="location-outline" size={18} color={palette.accent} />
              <View style={styles.searchInputWrap}>
                <Text style={styles.fieldLabel}>WHERE</Text>
                <TextInput value={city} onChangeText={setCity} placeholder="City or location" placeholderTextColor={palette.muted} style={styles.searchInput} returnKeyType="search" />
              </View>
            </View>
            <View style={styles.searchDivider} />
            <View style={styles.searchField}>
              <Ionicons name="people-outline" size={18} color={palette.accent} />
              <View style={styles.searchInputWrap}>
                <Text style={styles.fieldLabel}>GUESTS</Text>
                <TextInput value={guestCount} onChangeText={value => setGuestCount(value.replace(/\D/g, ''))} placeholder="Any size" placeholderTextColor={palette.muted} style={styles.searchInput} keyboardType="number-pad" />
              </View>
            </View>
            <Pressable style={styles.searchButton} onPress={() => setShowFilters(true)} accessibilityLabel="Search and filter services">
              <Ionicons name="search" size={20} color="#FFF" />
            </Pressable>
          </View>
          <Text style={styles.heroNote}>GOOD PEOPLE. GOOD PLACES. GOOD TIMES.</Text>
        </ImageBackground>

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionEyebrow}>A MARKETPLACE FOR MOMENTS</Text>
            <Text style={styles.sectionTitle}>Find your celebration <Text style={styles.sectionAccent}>people.</Text></Text>
          </View>
          <Text style={styles.sectionAside}>One place for every part of your day</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
          {categories.map(item => {
            const active = category === item.value;
            return (
              <Pressable key={item.value} onPress={() => setCategory(item.value)} style={[styles.categoryChip, active && styles.categoryChipActive]}>
                <Ionicons name={item.icon} size={16} color={active ? '#FFF' : palette.forest} />
                <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => setShowFilters(current => !current)} style={[styles.categoryChip, showFilters && styles.categoryChipActive]}>
            <Ionicons name="options-outline" size={16} color={showFilters ? '#FFF' : palette.forest} />
            <Text style={[styles.categoryText, showFilters && styles.categoryTextActive]}>Filters</Text>
          </Pressable>
        </ScrollView>

        {showFilters && (
          <View style={styles.filters}>
            <Text style={styles.filterLabel}>Starting price</Text>
            {[0, 50000, 100000, 200000].map(value => (
              <Pressable key={value} onPress={() => setMaxPrice(value)} style={[styles.filterChip, maxPrice === value && styles.filterChipActive]}>
                <Text style={[styles.filterChipText, maxPrice === value && styles.filterChipTextActive]}>
                  {value === 0 ? 'Any price' : `Under ${formatPrice(value)}`}
                </Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setVerifiedOnly(current => !current)} style={[styles.filterChip, verifiedOnly && styles.filterChipActive]}>
              <Text style={[styles.filterChipText, verifiedOnly && styles.filterChipTextActive]}>✓ Verified only</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.resultsHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.resultsTitle}>{category === 'All' ? `Loved in ${city || 'your city'}` : `${categories.find(item => item.value === category)?.label ?? category} in ${city || 'your city'}`}</Text>
            <Text style={styles.resultsCount}>{loading ? 'Finding thoughtful picks…' : `${sortedListings.length} ${sortedListings.length === 1 ? 'service' : 'services'} for your celebration`}</Text>
          </View>
          <Pressable onPress={cycleSort} style={styles.sortButton}>
            <Ionicons name="sparkles" size={14} color={palette.gold} />
            <Text style={styles.sortText}>{sort}</Text>
            <Ionicons name="chevron-down" size={14} color={palette.muted} />
          </Pressable>
        </View>

        {error ? (
          <View style={styles.emptyState}><Text style={styles.emptyTitle}>We couldn't load services</Text><Text style={styles.emptyText}>{error}</Text></View>
        ) : loading ? (
          <ActivityIndicator color={palette.accent} size="large" style={{ marginVertical: 48 }} />
        ) : sortedListings.length ? (
          <View style={styles.listingGrid}>
            {sortedListings.map(listing => (
              <ListingCard
                key={listing.id}
                listing={listing}
                saved={favorites.includes(listing.id)}
                width={cardWidth}
                onOpen={setSelected}
                onToggleFavorite={id => { void handleToggleFavorite(id); }}
              />
            ))}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="flower-outline" size={30} color={palette.gold} />
            <Text style={styles.emptyTitle}>No matches just yet</Text>
            <Text style={styles.emptyText}>Try another category or open up your guest count.</Text>
            <Pressable onPress={() => { setCategory('All'); setCity(''); setGuestCount(''); setMaxPrice(0); setVerifiedOnly(false); }} style={styles.clearButton}>
              <Text style={styles.clearButtonText}>Clear filters</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.footerBand}>
          <Text style={styles.footerEyebrow}>ONE PLACE. ALL THE PIECES.</Text>
          <Text style={styles.footerTitle}>From the first guest to the last dance.</Text>
          <Text style={styles.footerText}>Bring your whole celebration together. One shortlist, one conversation at a time.</Text>
        </View>
      </View>

      <Modal visible={Boolean(selected) && !bookingOpen} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <View style={styles.modalScrim}>
          <View style={styles.detailModal}>
            <Pressable style={styles.closeButton} onPress={() => setSelected(null)}><Ionicons name="close" size={22} color={palette.ink} /></Pressable>
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected?.imageUrl ? <ImageBackground source={{ uri: selected.imageUrl }} style={styles.detailImage} imageStyle={{ borderTopLeftRadius: radius.large, borderTopRightRadius: radius.large }} /> : null}
              <View style={styles.detailBody}>
                <Text style={styles.sectionEyebrow}>{selected?.category.toUpperCase()} · {selected?.subcategory.toUpperCase()}</Text>
                <Text style={styles.detailTitle}>{selected?.title}</Text>
                <Text style={styles.detailMeta}>{selected?.city} · {selected?.isVerified ? 'Verified provider' : 'Local provider'} · {selected?.providerName}</Text>
                <Text style={styles.detailDescription}>{selected?.description}</Text>
                <Text style={styles.detailPrice}>{selected ? formatPrice(selected.price) : ''} <Text style={styles.unitText}>{selected?.priceUnit}</Text></Text>
                <Pressable style={styles.primaryButton} onPress={requestBooking}>
                  <Text style={styles.primaryButtonText}>Request booking</Text><Ionicons name="arrow-forward" size={17} color="#FFF" />
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={bookingOpen} transparent animationType="slide" onRequestClose={() => setBookingOpen(false)}>
        <View style={styles.modalScrim}>
          <View style={styles.bookingModal}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.sectionEyebrow}>MAKE IT HAPPEN</Text><Text style={styles.bookingTitle}>Send a booking request</Text></View>
              <Pressable onPress={() => setBookingOpen(false)} style={styles.closeButtonInline}><Ionicons name="close" size={21} color={palette.ink} /></Pressable>
            </View>
            <Text style={styles.detailMeta}>{selected?.title} · {selected ? `${formatPrice(selected.price)} ${selected.priceUnit}` : ''}. The provider will confirm availability and final terms.</Text>
            <Text style={styles.inputLabel}>Event date (YYYY-MM-DD)</Text>
            <TextInput value={eventDate} onChangeText={setEventDate} placeholder="2026-12-31" style={styles.formInput} autoCapitalize="none" />
            <Text style={styles.inputLabel}>Expected guests</Text>
            <TextInput value={bookingGuests} onChangeText={value => setBookingGuests(value.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="100" style={styles.formInput} />
            <Text style={styles.inputLabel}>Message to provider</Text>
            <TextInput value={bookingMessage} onChangeText={setBookingMessage} placeholder="Share a few details about your event" multiline maxLength={1000} style={[styles.formInput, styles.messageInput]} />
            {bookingError ? <Text style={styles.errorText}>{bookingError}</Text> : null}
            <Pressable style={styles.primaryButton} onPress={() => { void submitBooking(); }}>
              <Text style={styles.primaryButtonText}>Send request</Text><Ionicons name="arrow-forward" size={17} color="#FFF" />
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.paper },
  pageContent: { alignItems: 'center', paddingBottom: 40 },
  shell: { width: '100%', maxWidth: 1200, paddingHorizontal: 22 },
  topbar: { height: 78, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 34, height: 34, borderRadius: 12, backgroundColor: palette.forest, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: palette.ink, fontFamily: 'DMSans_700Bold', fontSize: 18, letterSpacing: -0.5 },
  brandAccent: { color: palette.accent },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hostButton: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  hostButtonText: { color: palette.ink, fontFamily: 'DMSans_600SemiBold', fontSize: 12 },
  accountButton: { borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, height: 42, borderRadius: 24, paddingLeft: 12, paddingRight: 5, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { height: 31, width: 31, borderRadius: 16, backgroundColor: palette.accentLight, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: palette.accent, fontFamily: 'DMSans_700Bold' },
  hero: { minHeight: 420, borderRadius: radius.large, overflow: 'hidden', backgroundColor: palette.forest, justifyContent: 'center', paddingHorizontal: 36, paddingVertical: 34 },
  heroImage: { borderRadius: radius.large },
  heroCopy: { maxWidth: 660, marginBottom: 28 },
  heroEyebrow: { color: '#F4D6B0', fontFamily: 'DMSans_700Bold', fontSize: 10, letterSpacing: 1.4 },
  heroTitle: { color: '#FFFDF7', fontFamily: 'PlayfairDisplay_700Bold', fontSize: 42, lineHeight: 50, marginTop: 17 },
  heroEmphasis: { color: '#F4C9A6', fontFamily: 'PlayfairDisplay_600SemiBold' },
  heroDescription: { color: '#F1EEE7', fontFamily: 'DMSans_400Regular', fontSize: 15, marginTop: 12, maxWidth: 440, lineHeight: 24 },
  searchPanel: { minHeight: 78, maxWidth: 790, width: '100%', backgroundColor: '#FFF', borderRadius: 18, flexDirection: 'row', alignItems: 'center', padding: 9, gap: 14 },
  searchField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10 },
  searchInputWrap: { flex: 1 },
  fieldLabel: { color: palette.muted, fontFamily: 'DMSans_700Bold', fontSize: 9, letterSpacing: 0.8, marginBottom: 4 },
  searchInput: { fontFamily: 'DMSans_500Medium', color: palette.ink, fontSize: 13, padding: 0 },
  searchDivider: { width: 1, height: 35, backgroundColor: palette.line },
  searchButton: { width: 54, height: 54, borderRadius: 15, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  heroNote: { color: 'rgba(255,255,255,0.75)', fontFamily: 'DMSans_600SemiBold', fontSize: 9, letterSpacing: 1.3, marginTop: 19 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 48, marginBottom: 20 },
  sectionEyebrow: { color: palette.muted, fontFamily: 'DMSans_700Bold', fontSize: 9, letterSpacing: 1.3 },
  sectionTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 30, marginTop: 7 },
  sectionAccent: { color: palette.accent, fontFamily: 'PlayfairDisplay_600SemiBold' },
  sectionAside: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 12, marginBottom: 5 },
  categoryRow: { flexDirection: 'row', gap: 8, paddingBottom: 6 },
  categoryChip: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 99 },
  categoryChipActive: { backgroundColor: palette.forest, borderColor: palette.forest },
  categoryText: { color: palette.ink, fontFamily: 'DMSans_600SemiBold', fontSize: 11 },
  categoryTextActive: { color: '#FFF' },
  filters: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  filterLabel: { color: palette.muted, fontFamily: 'DMSans_600SemiBold', fontSize: 11, marginRight: 3 },
  filterChip: { borderWidth: 1, borderColor: palette.line, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: palette.card },
  filterChipActive: { borderColor: palette.accent, backgroundColor: palette.accentLight },
  filterChipText: { color: palette.ink, fontFamily: 'DMSans_500Medium', fontSize: 10 },
  filterChipTextActive: { color: palette.accent },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 18 },
  resultsTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 22 },
  resultsCount: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 12, marginTop: 3 },
  sortButton: { borderWidth: 1, borderColor: palette.line, borderRadius: 99, backgroundColor: palette.card, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 7 },
  sortText: { color: palette.ink, fontFamily: 'DMSans_600SemiBold', fontSize: 10 },
  listingGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  emptyState: { width: '100%', minHeight: 190, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.card, borderRadius: radius.medium, padding: 25, borderWidth: 1, borderColor: palette.line },
  emptyTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21, marginTop: 10 },
  emptyText: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 13, textAlign: 'center', marginTop: 7, maxWidth: 460 },
  clearButton: { marginTop: 16, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 99, backgroundColor: palette.accentLight },
  clearButtonText: { color: palette.accent, fontFamily: 'DMSans_700Bold', fontSize: 12 },
  footerBand: { backgroundColor: palette.forest, borderRadius: radius.large, marginTop: 30, padding: 28 },
  footerEyebrow: { color: '#F4C9A6', fontFamily: 'DMSans_700Bold', fontSize: 9, letterSpacing: 1.3 },
  footerTitle: { color: '#FFFDF7', fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 25, marginTop: 8, maxWidth: 540 },
  footerText: { color: '#E3E9E2', fontFamily: 'DMSans_400Regular', fontSize: 13, marginTop: 7, maxWidth: 580, lineHeight: 21 },
  modalScrim: { flex: 1, backgroundColor: 'rgba(22,31,26,0.58)', justifyContent: 'center', alignItems: 'center', padding: 18 },
  detailModal: { width: '100%', maxWidth: 560, maxHeight: '90%', backgroundColor: palette.card, borderRadius: radius.large, overflow: 'hidden' },
  closeButton: { position: 'absolute', top: 12, right: 12, zIndex: 2, width: 38, height: 38, borderRadius: 20, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  detailImage: { height: 230, backgroundColor: palette.soft },
  detailBody: { padding: 23 },
  detailTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_700Bold', fontSize: 29, marginTop: 8 },
  detailMeta: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 12, marginTop: 8, lineHeight: 19 },
  detailDescription: { color: palette.ink, fontFamily: 'DMSans_400Regular', fontSize: 14, lineHeight: 22, marginTop: 17 },
  detailPrice: { color: palette.ink, fontFamily: 'DMSans_700Bold', fontSize: 19, marginTop: 20 },
  unitText: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 13 },
  primaryButton: { backgroundColor: palette.accent, borderRadius: 13, minHeight: 48, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 20 },
  primaryButtonText: { color: '#FFF', fontFamily: 'DMSans_700Bold', fontSize: 13 },
  bookingModal: { width: '100%', maxWidth: 500, backgroundColor: palette.card, borderRadius: radius.large, padding: 23 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bookingTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 24, marginTop: 4 },
  closeButtonInline: { padding: 7 },
  inputLabel: { color: palette.ink, fontFamily: 'DMSans_600SemiBold', fontSize: 12, marginTop: 15, marginBottom: 6 },
  formInput: { borderWidth: 1, borderColor: palette.line, backgroundColor: '#FFFEFB', paddingHorizontal: 12, paddingVertical: 11, borderRadius: 11, color: palette.ink, fontFamily: 'DMSans_400Regular', fontSize: 13 },
  messageInput: { minHeight: 88, textAlignVertical: 'top' },
  errorText: { color: palette.danger, fontFamily: 'DMSans_500Medium', fontSize: 12, marginTop: 10 },
});
