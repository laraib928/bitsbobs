'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PostcodeData } from '@/lib/lookupPostcode';

const UK_POSTCODE_NORMALIZED_REGEX = /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/;

interface UsePostcodeLookupOptions {
  postcode: string;
  onSuccess: (data: PostcodeData) => void;
  debounceMs?: number;
  disabled?: boolean;
}

export function normalizeUkPostcode(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

export function isValidUkPostcodeFormat(raw: string): boolean {
  return UK_POSTCODE_NORMALIZED_REGEX.test(normalizeUkPostcode(raw));
}

export function usePostcodeLookup({
  postcode,
  onSuccess,
  debounceMs = 600,
  disabled = false,
}: UsePostcodeLookupOptions) {
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  const lastLookedUpRef = useRef<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const performLookup = useCallback(
    async (rawInput: string, options?: { force?: boolean; allowInvalidError?: boolean }) => {
      if (disabled) return;
      const trimmed = rawInput.trim();
      const normalized = normalizeUkPostcode(trimmed);

      if (!normalized) {
        if (options?.force) {
          setLookupError('Please enter a UK postcode.');
        } else {
          setLookupError(null);
        }
        return;
      }

      if (!UK_POSTCODE_NORMALIZED_REGEX.test(normalized)) {
        if (options?.force || options?.allowInvalidError) {
          setLookupError('Invalid UK postcode format (e.g. SW1A 1AA).');
        }
        return;
      }

      if (!options?.force && lastLookedUpRef.current === normalized) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      lastLookedUpRef.current = normalized;
      setLookupError(null);
      setIsLookingUp(true);

      try {
        const res = await fetch(`/api/postcode/${encodeURIComponent(normalized)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });

        const data = await res.json().catch(() => null);

        if (controller.signal.aborted) return;

        if (!res.ok || !data?.success) {
          setLookupError(
            data?.error ||
              'Postcode not found. Please check it or enter city and county manually.'
          );
          return;
        }

        onSuccessRef.current({
          postcode: data.postcode || trimmed.toUpperCase(),
          city: data.city || '',
          county: data.county || '',
          country: data.country || 'United Kingdom',
        });
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setLookupError(
          'Unable to reach postcode service. Please enter city and county manually.'
        );
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLookingUp(false);
        }
      }
    },
    [disabled]
  );

  // Auto-lookup after short pause when a valid UK postcode has been typed
  useEffect(() => {
    if (disabled) return;
    const normalized = normalizeUkPostcode(postcode);
    if (!normalized || !UK_POSTCODE_NORMALIZED_REGEX.test(normalized)) {
      return;
    }
    if (lastLookedUpRef.current === normalized) {
      return;
    }

    const timer = setTimeout(() => {
      performLookup(postcode, { force: false, allowInvalidError: false });
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [postcode, debounceMs, disabled, performLookup]);

  const handleBlur = useCallback(() => {
    if (!postcode.trim()) return;
    performLookup(postcode, { force: false, allowInvalidError: true });
  }, [postcode, performLookup]);

  const triggerLookup = useCallback(() => {
    performLookup(postcode, { force: true, allowInvalidError: true });
  }, [postcode, performLookup]);

  const clearError = useCallback(() => {
    setLookupError(null);
  }, []);

  return {
    isLookingUp,
    lookupError,
    setLookupError,
    clearError,
    handleBlur,
    triggerLookup,
  };
}
