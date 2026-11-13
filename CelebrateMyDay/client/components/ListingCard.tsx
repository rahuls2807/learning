import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatPrice, Listing } from '@/lib/api';
import { palette, radius } from '@/theme';

type Props = {
  listing: Listing;
  saved: boolean;
  width: number | `${number}%`;
  onOpen: (listing: Listing) => void;
  onToggleFavorite: (listingId: number) => void;
};

export function ListingCard({ listing, saved, width, onOpen, onToggleFavorite }: Props) {
  return (
    <View style={[styles.card, { width }]}>
      <Pressable onPress={() => onOpen(listing)} accessibilityRole="button" accessibilityLabel={`View ${listing.title}`}>
        <View style={styles.photoWrap}>
          {listing.imageUrl ? (
            <Image source={{ uri: listing.imageUrl }} style={styles.photo} resizeMode="cover" />
          ) : (
            <View style={[styles.photo, styles.photoFallback]}>
              <Ionicons name="sparkles" size={38} color={palette.gold} />
            </View>
          )}
          <View style={styles.photoTag}><Text style={styles.photoTagText}>{listing.subcategory.toUpperCase()}</Text></View>
        </View>
      </Pressable>
      <Pressable
        style={styles.heart}
        onPress={() => onToggleFavorite(listing.id)}
        accessibilityRole="button"
        accessibilityLabel={saved ? 'Remove from saved services' : 'Save service'}
      >
        <Ionicons name={saved ? 'heart' : 'heart-outline'} size={21} color={saved ? palette.accent : palette.ink} />
      </Pressable>
      <Pressable style={styles.content} onPress={() => onOpen(listing)}>
        <View style={styles.titleRow}>
          <View style={styles.titleColumn}>
            <Text style={styles.eyebrow} numberOfLines={1}>{listing.category} · {listing.city}</Text>
            <Text style={styles.title} numberOfLines={1}>{listing.title}</Text>
          </View>
          <Text style={styles.providerBadge}>{listing.isVerified ? 'Verified' : 'New'}</Text>
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {listing.capacity ? `Up to ${listing.capacity.toLocaleString('en-IN')} guests` : 'Capacity confirmed with provider'}
          {'  ·  '}{listing.providerName}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatPrice(listing.price)} <Text style={styles.unit}>{listing.priceUnit}</Text></Text>
          <Text style={styles.rating}>
            {listing.rating > 0 ? `★ ${listing.rating.toFixed(1)}` : 'New'}
          </Text>
        </View>
        <Text style={styles.details}>View details and request booking <Ionicons name="arrow-forward" size={14} color={palette.accent} /></Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: radius.medium,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    marginBottom: 18,
  },
  photoWrap: { height: 190, backgroundColor: palette.soft },
  photo: { width: '100%', height: '100%' },
  photoFallback: { alignItems: 'center', justifyContent: 'center' },
  photoTag: {
    position: 'absolute',
    left: 13,
    bottom: 13,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  photoTagText: { color: palette.ink, fontFamily: 'DMSans_700Bold', fontSize: 9, letterSpacing: 0.9 },
  heart: {
    position: 'absolute',
    right: 12,
    top: 12,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 15 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  titleColumn: { flex: 1 },
  eyebrow: { color: palette.muted, fontFamily: 'DMSans_500Medium', fontSize: 11 },
  title: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 19, marginTop: 4 },
  providerBadge: { color: palette.forest, fontFamily: 'DMSans_600SemiBold', fontSize: 10, backgroundColor: '#E8F0E9', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 99 },
  meta: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 12, marginTop: 11 },
  priceRow: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { color: palette.ink, fontFamily: 'DMSans_700Bold', fontSize: 15 },
  unit: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 11 },
  rating: { color: palette.gold, fontFamily: 'DMSans_600SemiBold', fontSize: 12 },
  details: { color: palette.accent, fontFamily: 'DMSans_600SemiBold', fontSize: 12, marginTop: 14 },
});
