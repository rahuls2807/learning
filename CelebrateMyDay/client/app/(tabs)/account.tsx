import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useApp } from '@/context/AppContext';
import { Account, apiRequest, Booking, Listing, ListingRequest, formatPrice, subcategories } from '@/lib/api';
import { palette, radius } from '@/theme';

type ListingForm = {
  title: string;
  category: string;
  subcategory: string;
  city: string;
  price: string;
  priceUnit: string;
  capacity: string;
  imageUrl: string;
  description: string;
};

const emptyListing: ListingForm = {
  title: '',
  category: 'Venues',
  subcategory: 'Mandap',
  city: '',
  price: '',
  priceUnit: 'event onwards',
  capacity: '',
  imageUrl: '',
  description: '',
};

export default function AccountScreen() {
  const params = useLocalSearchParams<{ mode?: string; type?: string }>();
  const { account, token, ready, notice, setNotice, login, register, logout } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<Account['role']>('Client');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [listingForm, setListingForm] = useState<ListingForm>(emptyListing);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [listingError, setListingError] = useState('');
  const [savingListing, setSavingListing] = useState(false);

  useEffect(() => {
    if (params.mode === 'register') setMode('register');
    if (params.type === 'Provider') setRole('Provider');
  }, [params.mode, params.type]);

  const loadDashboard = useCallback(async () => {
    if (!account || !token) {
      setBookings([]);
      setListings([]);
      return;
    }
    setDashboardLoading(true);
    setDashboardError('');
    try {
      const [nextBookings, nextListings] = await Promise.all([
        apiRequest<Booking[]>('/api/bookings', token),
        account.role === 'Provider' ? apiRequest<Listing[]>('/api/provider/listings', token) : Promise.resolve([]),
      ]);
      setBookings(nextBookings);
      setListings(nextListings);
    } catch (reason) {
      setDashboardError(reason instanceof Error ? reason.message : 'Your dashboard could not be loaded.');
    } finally {
      setDashboardLoading(false);
    }
  }, [account, token]);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  async function submitAuth() {
    setAuthError('');
    setNotice('');
    try {
      if (mode === 'register') await register(name, email, password, role);
      else await login(email, password);
      setPassword('');
      setName('');
    } catch (reason) {
      setAuthError(reason instanceof Error ? reason.message : 'Could not complete sign in.');
    }
  }

  function setListingField<K extends keyof ListingForm>(field: K, value: ListingForm[K]) {
    setListingForm(current => ({ ...current, [field]: value }));
  }

  function chooseCategory(category: string) {
    const values = subcategories[category] ?? [];
    setListingForm(current => ({ ...current, category, subcategory: values[0] ?? '' }));
  }

  function editListing(listing: Listing) {
    setEditingId(listing.id);
    setListingError('');
    setListingForm({
      title: listing.title,
      category: listing.category,
      subcategory: listing.subcategory,
      city: listing.city,
      price: String(listing.price),
      priceUnit: listing.priceUnit,
      capacity: listing.capacity ? String(listing.capacity) : '',
      imageUrl: listing.imageUrl ?? '',
      description: listing.description,
    });
  }

  function resetListing() {
    setEditingId(null);
    setListingForm(emptyListing);
    setListingError('');
  }

  async function saveListing() {
    if (!token) return;
    setSavingListing(true);
    setListingError('');
    const request: ListingRequest = {
      title: listingForm.title.trim(),
      category: listingForm.category,
      subcategory: listingForm.subcategory,
      city: listingForm.city.trim(),
      description: listingForm.description.trim(),
      price: Number(listingForm.price),
      priceUnit: listingForm.priceUnit,
      capacity: listingForm.capacity ? Number(listingForm.capacity) : null,
      imageUrl: listingForm.imageUrl.trim() || null,
    };
    try {
      await apiRequest(
        editingId ? `/api/listings/${editingId}` : '/api/listings',
        token,
        { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(request) },
      );
      resetListing();
      setNotice(editingId ? 'Your service has been updated.' : 'Your service is now listed.');
      await loadDashboard();
    } catch (reason) {
      setListingError(reason instanceof Error ? reason.message : 'Could not save this service.');
    } finally {
      setSavingListing(false);
    }
  }

  async function setListingActive(listing: Listing, active: boolean) {
    if (!token) return;
    try {
      await apiRequest(
        active ? `/api/listings/${listing.id}/activate` : `/api/listings/${listing.id}`,
        token,
        { method: active ? 'POST' : 'DELETE' },
      );
      await loadDashboard();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : 'Could not update this service.');
    }
  }

  async function updateBooking(booking: Booking, status: 'Accepted' | 'Declined' | 'Cancelled') {
    if (!token) return;
    try {
      if (status === 'Cancelled') {
        await apiRequest(`/api/bookings/${booking.id}/cancel`, token, { method: 'POST' });
      } else {
        await apiRequest(`/api/bookings/${booking.id}/status`, token, {
          method: 'PUT',
          body: JSON.stringify({ status }),
        });
      }
      setNotice(status === 'Cancelled' ? 'Your request has been cancelled.' : `Booking request ${status.toLowerCase()}.`);
      await loadDashboard();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : 'Could not update this booking.');
    }
  }

  if (!ready) {
    return <View style={styles.center}><ActivityIndicator size="large" color={palette.accent} /></View>;
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.shell}>
        <Text style={styles.eyebrow}>{account?.role === 'Provider' ? 'PROVIDER WORKSPACE' : 'YOUR CELEBRATION'}</Text>
        <Text style={styles.pageTitle}>{account ? `Hello, ${account.name}` : 'Your day, all in one place'}</Text>
        <Text style={styles.subtitle}>{account ? account.role === 'Provider' ? 'Manage your services and respond to booking requests.' : 'Keep your booking requests and plans in one place.' : 'Sign in to plan an event or manage your provider business.'}</Text>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        {!account ? (
          <View style={styles.authCard}>
            <View style={styles.authTabs}>
              <Pressable onPress={() => { setMode('login'); setAuthError(''); }} style={[styles.authTab, mode === 'login' && styles.authTabActive]}>
                <Text style={[styles.authTabText, mode === 'login' && styles.authTabTextActive]}>Sign in</Text>
              </Pressable>
              <Pressable onPress={() => { setMode('register'); setAuthError(''); }} style={[styles.authTab, mode === 'register' && styles.authTabActive]}>
                <Text style={[styles.authTabText, mode === 'register' && styles.authTabTextActive]}>Create account</Text>
              </Pressable>
            </View>
            <Text style={styles.authTitle}>{mode === 'register' ? 'Join the celebration' : 'Welcome back'}</Text>
            <Text style={styles.authIntro}>{mode === 'register' ? 'Create a client account to plan your event, or a provider account to list your services.' : 'Sign in to manage your celebration or provider business.'}</Text>
            {mode === 'register' ? (
              <>
                <Text style={styles.inputLabel}>Your name</Text>
                <TextInput value={name} onChangeText={setName} placeholder="How should we address you?" autoComplete="name" style={styles.input} />
                <Text style={styles.inputLabel}>Account type</Text>
                <View style={styles.choiceRow}>
                  {(['Client', 'Provider'] as const).map(item => (
                    <Pressable key={item} onPress={() => setRole(item)} style={[styles.choice, role === item && styles.choiceActive]}>
                      <Ionicons name={item === 'Client' ? 'heart-outline' : 'storefront-outline'} size={16} color={role === item ? '#FFF' : palette.forest} />
                      <Text style={[styles.choiceText, role === item && styles.choiceTextActive]}>{item}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <Text style={styles.inputLabel}>Email address</Text>
            <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" style={styles.input} />
            <Text style={styles.inputLabel}>Password</Text>
            <TextInput value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete={mode === 'register' ? 'new-password' : 'current-password'} style={styles.input} />
            {authError ? <Text style={styles.error}>{authError}</Text> : null}
            <Pressable style={styles.primaryButton} onPress={() => { void submitAuth(); }}>
              <Text style={styles.primaryButtonText}>{mode === 'register' ? 'Create your account' : 'Sign in'}</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFF" />
            </Pressable>
            <Text style={styles.securityNote}>Your account and booking data are shared securely between the web and mobile app.</Text>
          </View>
        ) : dashboardLoading ? (
          <ActivityIndicator size="large" color={palette.accent} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={styles.accountBar}>
              <View style={styles.accountIdentity}>
                <View style={styles.identityIcon}><Ionicons name={account.role === 'Provider' ? 'storefront' : 'person'} size={18} color={palette.accent} /></View>
                <View><Text style={styles.accountName}>{account.name}</Text><Text style={styles.accountEmail}>{account.email} · {account.role}</Text></View>
              </View>
              <Pressable onPress={() => { void logout(); }} style={styles.outlineButton}><Text style={styles.outlineButtonText}>Sign out</Text></Pressable>
            </View>
            {dashboardError ? <Text style={styles.error}>{dashboardError}</Text> : null}
            {account.role === 'Provider' ? (
              <ProviderDashboard
                listings={listings}
                bookings={bookings}
                listingForm={listingForm}
                editingId={editingId}
                listingError={listingError}
                savingListing={savingListing}
                onFieldChange={setListingField}
                onChooseCategory={chooseCategory}
                onSaveListing={() => { void saveListing(); }}
                onResetListing={resetListing}
                onEditListing={editListing}
                onSetListingActive={setListingActive}
                onUpdateBooking={updateBooking}
              />
            ) : (
              <ClientDashboard bookings={bookings} onUpdateBooking={updateBooking} onBrowse={() => router.navigate('/(tabs)')} />
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

type ProviderDashboardProps = {
  listings: Listing[];
  bookings: Booking[];
  listingForm: ListingForm;
  editingId: number | null;
  listingError: string;
  savingListing: boolean;
  onFieldChange: <K extends keyof ListingForm>(field: K, value: ListingForm[K]) => void;
  onChooseCategory: (category: string) => void;
  onSaveListing: () => void;
  onResetListing: () => void;
  onEditListing: (listing: Listing) => void;
  onSetListingActive: (listing: Listing, active: boolean) => void;
  onUpdateBooking: (booking: Booking, status: 'Accepted' | 'Declined' | 'Cancelled') => void;
};

function ProviderDashboard(props: ProviderDashboardProps) {
  const categories = Object.keys(subcategories);
  return (
    <>
      <View style={styles.dashboardHeading}>
        <Text style={styles.sectionTitle}>Your services</Text>
        <Text style={styles.sectionIntro}>Add or update what you offer. Prices are starting rates in Indian rupees.</Text>
      </View>
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>{props.editingId ? 'Edit your service' : 'List a new service'}</Text>
        <Field label="Business or service name" value={props.listingForm.title} onChangeText={value => props.onFieldChange('title', value)} placeholder="e.g. The Gulmohar Courtyard" />
        <Text style={styles.inputLabel}>Category</Text>
        <View style={styles.choiceRow}>
          {categories.map(category => (
            <Pressable key={category} onPress={() => props.onChooseCategory(category)} style={[styles.choice, props.listingForm.category === category && styles.choiceActive]}>
              <Text style={[styles.choiceText, props.listingForm.category === category && styles.choiceTextActive]}>{category}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.inputLabel}>Service type</Text>
        <View style={styles.choiceRow}>
          {(subcategories[props.listingForm.category] ?? []).map(item => (
            <Pressable key={item} onPress={() => props.onFieldChange('subcategory', item)} style={[styles.choice, props.listingForm.subcategory === item && styles.choiceActive]}>
              <Text style={[styles.choiceText, props.listingForm.subcategory === item && styles.choiceTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="City" value={props.listingForm.city} onChangeText={value => props.onFieldChange('city', value)} placeholder="Jaipur, Rajasthan" />
        <Field label="Starting rate (₹)" value={props.listingForm.price} onChangeText={value => props.onFieldChange('price', value.replace(/[^\d.]/g, ''))} placeholder="50000" keyboardType="decimal-pad" />
        <Text style={styles.inputLabel}>Rate unit</Text>
        <View style={styles.choiceRow}>
          {['event onwards', 'per guest', 'package onwards', 'day onwards'].map(item => (
            <Pressable key={item} onPress={() => props.onFieldChange('priceUnit', item)} style={[styles.choice, props.listingForm.priceUnit === item && styles.choiceActive]}>
              <Text style={[styles.choiceText, props.listingForm.priceUnit === item && styles.choiceTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="Maximum guests (optional)" value={props.listingForm.capacity} onChangeText={value => props.onFieldChange('capacity', value.replace(/\D/g, ''))} placeholder="e.g. 300" keyboardType="number-pad" />
        <Field label="Photo URL (optional)" value={props.listingForm.imageUrl} onChangeText={value => props.onFieldChange('imageUrl', value)} placeholder="https://..." autoCapitalize="none" />
        <Field label="About this service" value={props.listingForm.description} onChangeText={value => props.onFieldChange('description', value)} placeholder="Tell clients what makes your service special" multiline />
        {props.listingError ? <Text style={styles.error}>{props.listingError}</Text> : null}
        <View style={styles.buttonRow}>
          <Pressable disabled={props.savingListing} style={[styles.primaryButton, props.savingListing && styles.buttonDisabled]} onPress={props.onSaveListing}>
            <Text style={styles.primaryButtonText}>{props.savingListing ? 'Saving…' : props.editingId ? 'Save changes' : 'Publish service'}</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFF" />
          </Pressable>
          {props.editingId ? <Pressable style={styles.outlineButton} onPress={props.onResetListing}><Text style={styles.outlineButtonText}>Cancel edit</Text></Pressable> : null}
        </View>
      </View>

      <View style={styles.dashboardHeading}>
        <Text style={styles.sectionTitle}>Your live and paused services</Text>
      </View>
      {props.listings.length ? props.listings.map(listing => (
        <View key={listing.id} style={styles.listingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{listing.title}</Text>
            <Text style={styles.rowMeta}>{listing.category} · {listing.subcategory} · {formatPrice(listing.price)} {listing.priceUnit}</Text>
            <Text style={styles.rowStatus}>{listing.isActive ? 'Published' : 'Paused'}</Text>
          </View>
          <View style={styles.rowActions}>
            <Pressable style={styles.outlineButton} onPress={() => props.onEditListing(listing)}><Text style={styles.outlineButtonText}>Edit</Text></Pressable>
            <Pressable style={styles.outlineButton} onPress={() => props.onSetListingActive(listing, !listing.isActive)}>
              <Text style={styles.outlineButtonText}>{listing.isActive ? 'Pause' : 'Publish'}</Text>
            </Pressable>
          </View>
        </View>
      )) : <EmptyPanel title="Your services will appear here" text="Add a venue, catering, decoration, or other event service to get started." />}

      <View style={styles.dashboardHeading}>
        <Text style={styles.sectionTitle}>Booking requests</Text>
        <Text style={styles.sectionIntro}>{props.bookings.filter(item => item.status === 'Requested').length} awaiting response</Text>
      </View>
      {props.bookings.length ? props.bookings.map(booking => (
        <BookingCard key={booking.id} booking={booking} provider onUpdate={props.onUpdateBooking} />
      )) : <EmptyPanel title="No requests yet" text="New client booking requests will appear here." />}
    </>
  );
}

function ClientDashboard({
  bookings,
  onUpdateBooking,
  onBrowse,
}: {
  bookings: Booking[];
  onUpdateBooking: ProviderDashboardProps['onUpdateBooking'];
  onBrowse: () => void;
}) {
  return (
    <>
      <View style={styles.dashboardHeading}>
        <Text style={styles.sectionTitle}>Your booking requests</Text>
        <Text style={styles.sectionIntro}>A request is confirmed only after the provider accepts and you agree on final terms.</Text>
      </View>
      <Pressable onPress={onBrowse} style={[styles.primaryButton, { alignSelf: 'flex-start' }]}>
        <Text style={styles.primaryButtonText}>Find services</Text><Ionicons name="arrow-forward" size={16} color="#FFF" />
      </Pressable>
      {bookings.length ? bookings.map(booking => (
        <BookingCard key={booking.id} booking={booking} provider={false} onUpdate={onUpdateBooking} />
      )) : <EmptyPanel title="No bookings yet" text="Find a mandap, hall, caterer, or decorator to start planning." />}
    </>
  );
}

function BookingCard({
  booking,
  provider,
  onUpdate,
}: {
  booking: Booking;
  provider: boolean;
  onUpdate: ProviderDashboardProps['onUpdateBooking'];
}) {
  const date = new Date(`${booking.eventDate}T00:00:00`).toLocaleDateString('en-IN', { dateStyle: 'long' });
  return (
    <View style={styles.bookingCard}>
      <View style={styles.bookingTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>{booking.listingTitle}</Text>
          <Text style={styles.rowMeta}>{booking.category} · {booking.city}</Text>
        </View>
        <Text style={[styles.status, booking.status === 'Accepted' && styles.statusAccepted, booking.status === 'Declined' && styles.statusDeclined]}>{booking.status}</Text>
      </View>
      <View style={styles.bookingFacts}>
        <Text style={styles.fact}><Text style={styles.factLabel}>EVENT DATE  </Text>{date}</Text>
        <Text style={styles.fact}><Text style={styles.factLabel}>GUESTS  </Text>{booking.guestCount.toLocaleString('en-IN')}</Text>
        <Text style={styles.fact}><Text style={styles.factLabel}>RATE  </Text>{formatPrice(booking.price)} {booking.priceUnit}</Text>
      </View>
      {provider ? <Text style={styles.rowMeta}>Client: {booking.clientName} · {booking.clientEmail}</Text> : null}
      {booking.message ? <Text style={styles.message}>{booking.message}</Text> : null}
      <View style={styles.rowActions}>
        {provider && booking.status === 'Requested' ? (
          <>
            <Pressable style={styles.primarySmall} onPress={() => onUpdate(booking, 'Accepted')}><Text style={styles.primarySmallText}>Accept</Text></Pressable>
            <Pressable style={styles.outlineButton} onPress={() => onUpdate(booking, 'Declined')}><Text style={styles.outlineButtonText}>Decline</Text></Pressable>
          </>
        ) : !provider && ['Requested', 'Accepted'].includes(booking.status) ? (
          <Pressable style={styles.outlineButton} onPress={() => onUpdate(booking, 'Cancelled')}><Text style={styles.outlineButtonDanger}>Cancel request</Text></Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad';
  autoCapitalize?: 'none' | 'sentences';
}) {
  return (
    <>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        maxLength={multiline ? 2000 : 254}
        style={[styles.input, multiline && styles.textArea]}
      />
    </>
  );
}

function EmptyPanel({ title, text }: { title: string; text: string }) {
  return <View style={styles.emptyPanel}><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.paper },
  content: { alignItems: 'center', paddingBottom: 45 },
  shell: { width: '100%', maxWidth: 900, paddingHorizontal: 22, paddingTop: 34 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.paper },
  eyebrow: { color: palette.muted, fontFamily: 'DMSans_700Bold', fontSize: 9, letterSpacing: 1.4 },
  pageTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 30, marginTop: 7 },
  subtitle: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 13, marginTop: 6, lineHeight: 20 },
  notice: { color: palette.forest, fontFamily: 'DMSans_600SemiBold', fontSize: 12, marginTop: 16, padding: 12, backgroundColor: '#E8F0E9', borderRadius: 12 },
  authCard: { backgroundColor: palette.card, borderRadius: radius.large, borderWidth: 1, borderColor: palette.line, marginTop: 24, padding: 22, maxWidth: 520, width: '100%', alignSelf: 'center' },
  authTabs: { flexDirection: 'row', backgroundColor: palette.soft, borderRadius: 11, padding: 4 },
  authTab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 9 },
  authTabActive: { backgroundColor: palette.card },
  authTabText: { color: palette.muted, fontFamily: 'DMSans_600SemiBold', fontSize: 12 },
  authTabTextActive: { color: palette.ink },
  authTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 25, marginTop: 23 },
  authIntro: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 12, lineHeight: 19, marginTop: 7 },
  inputLabel: { color: palette.ink, fontFamily: 'DMSans_600SemiBold', fontSize: 11, marginTop: 14, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: palette.line, backgroundColor: '#FFFEFB', paddingHorizontal: 12, paddingVertical: 11, borderRadius: 11, color: palette.ink, fontFamily: 'DMSans_400Regular', fontSize: 13 },
  textArea: { minHeight: 92, textAlignVertical: 'top' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: palette.line, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: palette.card },
  choiceActive: { borderColor: palette.forest, backgroundColor: palette.forest },
  choiceText: { color: palette.ink, fontFamily: 'DMSans_500Medium', fontSize: 10 },
  choiceTextActive: { color: '#FFF' },
  primaryButton: { backgroundColor: palette.accent, borderRadius: 12, minHeight: 46, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 17 },
  primaryButtonText: { color: '#FFF', fontFamily: 'DMSans_700Bold', fontSize: 12 },
  buttonDisabled: { opacity: 0.6 },
  securityNote: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 14 },
  error: { color: palette.danger, fontFamily: 'DMSans_500Medium', fontSize: 12, marginTop: 10 },
  accountBar: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: radius.medium, padding: 14, marginTop: 23, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  accountIdentity: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  identityIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: palette.accentLight, alignItems: 'center', justifyContent: 'center' },
  accountName: { color: palette.ink, fontFamily: 'DMSans_700Bold', fontSize: 13 },
  accountEmail: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 10, marginTop: 3 },
  outlineButton: { borderWidth: 1, borderColor: palette.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: palette.card },
  outlineButtonText: { color: palette.ink, fontFamily: 'DMSans_600SemiBold', fontSize: 10 },
  outlineButtonDanger: { color: palette.danger, fontFamily: 'DMSans_600SemiBold', fontSize: 10 },
  dashboardHeading: { marginTop: 26, marginBottom: 12 },
  sectionTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 22 },
  sectionIntro: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 11, marginTop: 5, lineHeight: 17 },
  panel: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: radius.medium, padding: 17 },
  panelTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 20, marginBottom: 2 },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: 9, flexWrap: 'wrap' },
  listingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: 13, padding: 13, marginBottom: 8 },
  rowTitle: { color: palette.ink, fontFamily: 'DMSans_700Bold', fontSize: 13 },
  rowMeta: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 10, marginTop: 5, lineHeight: 16 },
  rowStatus: { color: palette.forest, fontFamily: 'DMSans_600SemiBold', fontSize: 9, marginTop: 5 },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 12 },
  emptyPanel: { alignItems: 'center', padding: 24, borderRadius: radius.medium, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.card },
  emptyTitle: { color: palette.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 18, textAlign: 'center' },
  emptyText: { color: palette.muted, fontFamily: 'DMSans_400Regular', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 6, maxWidth: 430 },
  bookingCard: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: 13, padding: 14, marginBottom: 10 },
  bookingTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 9 },
  status: { color: palette.gold, fontFamily: 'DMSans_700Bold', fontSize: 10, backgroundColor: '#F6EFDF', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 99 },
  statusAccepted: { color: palette.forest, backgroundColor: '#E8F0E9' },
  statusDeclined: { color: palette.danger, backgroundColor: '#F8E8E6' },
  bookingFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 13 },
  fact: { color: palette.ink, fontFamily: 'DMSans_500Medium', fontSize: 10 },
  factLabel: { color: palette.muted, fontFamily: 'DMSans_700Bold', fontSize: 8 },
  message: { color: palette.ink, fontFamily: 'DMSans_400Regular', fontSize: 11, lineHeight: 17, marginTop: 9 },
  primarySmall: { backgroundColor: palette.forest, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9 },
  primarySmallText: { color: '#FFF', fontFamily: 'DMSans_700Bold', fontSize: 10 },
});
