import Constants from 'expo-constants';

export type Account = {
  id: string;
  name: string;
  email: string;
  role: 'Client' | 'Provider';
};

export type Listing = {
  id: number;
  title: string;
  category: string;
  subcategory: string;
  city: string;
  description: string;
  price: number;
  priceUnit: string;
  capacity: number | null;
  imageUrl: string | null;
  providerName: string;
  rating: number;
  reviewCount: number;
  isVerified: boolean;
  isActive: boolean;
};

export type Booking = {
  id: number;
  listingId: number;
  listingTitle: string;
  category: string;
  city: string;
  price: number;
  priceUnit: string;
  clientName: string;
  clientEmail: string;
  eventDate: string;
  guestCount: number;
  message: string;
  status: string;
  createdAtUtc: string;
};

export type ListingRequest = Pick<
  Listing,
  'title' | 'category' | 'subcategory' | 'city' | 'description' | 'price' | 'priceUnit' | 'capacity' | 'imageUrl'
>;

const developmentHostUri = Constants.expoConfig?.hostUri;
const developmentHost = developmentHostUri ? new URL(`http://${developmentHostUri}`).hostname : '127.0.0.1';
const apiBaseUrl = (process.env.EXPO_PUBLIC_API_URL || `http://${developmentHost}:5168`).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
  path: string,
  token?: string | null,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers,
    credentials: 'omit',
  });
  if (response.status === 204) return null as T;

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = getErrorMessage(body) || `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return body as T;
}

function getErrorMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const problem = body as { detail?: unknown; message?: unknown; errors?: unknown };
  if (typeof problem.detail === 'string') return problem.detail;
  if (typeof problem.message === 'string') return problem.message;
  if (problem.errors && typeof problem.errors === 'object') {
    const messages = Object.values(problem.errors as Record<string, unknown>)
      .flatMap(value => Array.isArray(value) ? value : [])
      .filter((value): value is string => typeof value === 'string');
    if (messages.length) return messages.join(' ');
  }
  return null;
}

export function formatPrice(value: number): string {
  return `₹${Number(value).toLocaleString('en-IN')}`;
}

export const categories = [
  { value: 'All', label: 'All finds', icon: 'sparkles' },
  { value: 'Venues', label: 'Mandaps & halls', icon: 'home' },
  { value: 'Catering', label: 'Catering', icon: 'restaurant' },
  { value: 'Decoration', label: 'Decoration', icon: 'flower' },
  { value: 'Music', label: 'Music & DJs', icon: 'musical-notes' },
  { value: 'Photography', label: 'Photography', icon: 'camera' },
  { value: 'Planning', label: 'Planners', icon: 'calendar' },
] as const;

export const subcategories: Record<string, string[]> = {
  Venues: ['Mandap', 'Party Hall'],
  Catering: ['Live stations', 'Regional menus', 'Vegetarian & Jain', 'North Indian', 'South Indian'],
  Decoration: ['Floral mandap', 'Lighting & stage', 'Traditional decor', 'Minimal decor'],
  Music: ['Live band', 'DJ & sound', 'Dhol & baraat'],
  Photography: ['Wedding photography', 'Candid photography'],
  Planning: ['Full-service planner', 'Day-of coordination'],
};
