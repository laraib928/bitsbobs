export interface PostcodeData {
  postcode: string;
  city: string;
  county: string;
  country: string;
}

export interface AddressLookupOption {
  id: string;
  label: string;
  line1: string;
  line2: string;
  town: string;
  county: string;
  postcode: string;
}

export interface AddressLookupResponse {
  success: boolean;
  postcode?: string;
  city?: string;
  county?: string;
  addresses: AddressLookupOption[];
  manualFallback?: boolean;
  error?: string;
}

/**
 * Looks up UK postcode data from the free, keyless Postcodes.io API.
 * Used as a safe fallback for city/county/postcode formatting.
 */
export async function lookupPostcode(rawPostcode: string): Promise<PostcodeData | null> {
  const clean = rawPostcode.trim().replace(/\s+/g, '').toUpperCase();
  if (clean.length < 2) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(clean)}`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (!res.ok || res.status === 404) {
      return null;
    }

    const data = await res.json();
    if (data.status !== 200 || !data.result) {
      return null;
    }

    const result = data.result;
    return {
      postcode: result.postcode || rawPostcode.trim().toUpperCase(),
      city: result.admin_district || '',
      county: result.admin_county || result.region || '',
      country: result.country || 'United Kingdom',
    };
  } catch (error) {
    console.warn('Postcode lookup failed or timed out:', error);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Client-safe helper calling our server-side /api/address-lookup route.
 * Never exposes API keys in the browser.
 */
export async function findUkAddresses(rawPostcode: string): Promise<AddressLookupResponse> {
  const clean = rawPostcode.trim();
  if (!clean) {
    return { success: false, addresses: [], error: 'Please enter a UK postcode.' };
  }

  try {
    const res = await fetch(`/api/address-lookup?postcode=${encodeURIComponent(clean)}`, {
      headers: { Accept: 'application/json' },
    });
    const data = (await res.json()) as AddressLookupResponse;
    return {
      success: Boolean(data.success),
      postcode: data.postcode,
      city: data.city,
      county: data.county,
      addresses: Array.isArray(data.addresses) ? data.addresses : [],
      manualFallback: data.manualFallback,
      error: data.error,
    };
  } catch {
    return {
      success: false,
      addresses: [],
      error: 'Network error while looking up postcode. Please enter your address manually.',
    };
  }
}
