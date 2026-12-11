import { NextRequest, NextResponse } from 'next/server';
import { lookupPostcode, type AddressLookupOption } from '@/lib/lookupPostcode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UK_POSTCODE_REGEX = /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawPostcode = (searchParams.get('postcode') || '').trim();

  if (!rawPostcode) {
    return NextResponse.json(
      {
        success: false,
        addresses: [],
        error: 'Please enter a UK postcode.',
      },
      { status: 400 }
    );
  }

  if (!UK_POSTCODE_REGEX.test(rawPostcode)) {
    return NextResponse.json(
      {
        success: false,
        addresses: [],
        error: 'Please enter a valid UK postcode (e.g. M1 1AE or SW1A 2AA).',
      },
      { status: 400 }
    );
  }

  const normalized = rawPostcode.replace(/\s+/g, '').toUpperCase();
  const idealApiKey = process.env.IDEAL_POSTCODES_API_KEY?.trim();

  // 1. Primary: Ideal Postcodes server-side lookup (full street address dropdown)
  if (idealApiKey) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const apiUrl = `https://api.ideal-postcodes.co.uk/v1/postcodes/${encodeURIComponent(
        normalized
      )}?api_key=${encodeURIComponent(idealApiKey)}`;

      const res = await fetch(apiUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });

      if (res.status === 404) {
        return NextResponse.json(
          {
            success: false,
            addresses: [],
            error: 'No addresses found for that postcode. Please check it or enter your address manually.',
          },
          { status: 404 }
        );
      }

      if (res.status === 429 || res.status === 402) {
        return NextResponse.json(
          {
            success: false,
            addresses: [],
            error: 'Address lookup limit reached. Please enter your address manually.',
          },
          { status: 429 }
        );
      }

      if (res.ok) {
        const json = await res.json();
        const rawResults = Array.isArray(json.result) ? json.result : [];

        if (rawResults.length === 0) {
          return NextResponse.json(
            {
              success: false,
              addresses: [],
              error: 'No addresses found for that postcode. Please enter your address manually.',
            },
            { status: 404 }
          );
        }

        const addresses: AddressLookupOption[] = rawResults.map((item: any, idx: number) => {
          const line1 = item.line_1 || '';
          const line2 = [item.line_2, item.line_3].filter(Boolean).join(', ');
          const town = item.post_town || '';
          const county = item.county || item.administrative_county || '';
          const postcode = item.postcode || rawPostcode.toUpperCase();
          const label = [line1, line2, town, postcode].filter(Boolean).join(', ');

          return {
            id: item.udprn ? String(item.udprn) : `${normalized}-${idx}`,
            label,
            line1,
            line2,
            town,
            county,
            postcode,
          };
        });

        return NextResponse.json({
          success: true,
          postcode: addresses[0]?.postcode || rawPostcode.toUpperCase(),
          city: addresses[0]?.town || '',
          county: addresses[0]?.county || '',
          addresses,
        });
      }
    } catch (err) {
      console.warn('[AddressLookup] Ideal Postcodes error, falling back to Postcodes.io:', err);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // 2. Fallback: Postcodes.io (free, keyless) for city/county/postcode formatting
  const fallback = await lookupPostcode(rawPostcode);
  if (!fallback) {
    return NextResponse.json(
      {
        success: false,
        addresses: [],
        error: 'Postcode not found. Please check and try again, or enter your address manually.',
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    success: true,
    postcode: fallback.postcode,
    city: fallback.city,
    county: fallback.county,
    addresses: [],
    manualFallback: true,
  });
}
