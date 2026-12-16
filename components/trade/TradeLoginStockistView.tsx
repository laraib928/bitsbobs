'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  tradeSignInAction,
  tradeSignUpAction,
  forgotPasswordAction,
} from '@/lib/actions/auth';
import { EyeIcon, EyeOffIcon } from '@/components/ui/Icons';
import { findUkAddresses, type AddressLookupOption } from '@/lib/lookupPostcode';
import { usePostcodeLookup } from '@/lib/hooks/usePostcodeLookup';

interface TradeLoginStockistViewProps {
  isLookupConfigured?: boolean;
}

export function TradeLoginStockistView({}: TradeLoginStockistViewProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/trade/shop';
  const initialTab = searchParams.get('tab') === 'login' ? 'login' : 'register';
  const resetSuccess = searchParams.get('reset') === 'success';
  const errorParam = searchParams.get('error');

  const [activeTab, setActiveTab] = useState<'login' | 'register'>(initialTab);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Forgot password state
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

  // Registration basic details
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [telephone, setTelephone] = useState('');
  const [email, setEmail] = useState('');
  const [retailType, setRetailType] = useState('Convenience store');
  const [symbolGroup, setSymbolGroup] = useState('');
  const [sameDelivery, setSameDelivery] = useState(true);
  const [notes, setNotes] = useState('');
  const [repVisit, setRepVisit] = useState(false);

  // Trading address state
  const [tradingPostcode, setTradingPostcode] = useState('');
  const [tradingAddressLine1, setTradingAddressLine1] = useState('');
  const [tradingAddressLine2, setTradingAddressLine2] = useState('');
  const [tradingAddressLine3, setTradingAddressLine3] = useState('');
  const [tradingTown, setTradingTown] = useState('');
  const [tradingAddressOptions, setTradingAddressOptions] = useState<AddressLookupOption[]>([]);
  const [isSearchingTradingDropdown, setIsSearchingTradingDropdown] = useState(false);

  // Delivery address state
  const [deliveryPostcode, setDeliveryPostcode] = useState('');
  const [deliveryAddressLine1, setDeliveryAddressLine1] = useState('');
  const [deliveryAddressLine2, setDeliveryAddressLine2] = useState('');
  const [deliveryAddressLine3, setDeliveryAddressLine3] = useState('');
  const [deliveryTown, setDeliveryTown] = useState('');
  const [deliveryAddressOptions, setDeliveryAddressOptions] = useState<AddressLookupOption[]>([]);
  const [isSearchingDeliveryDropdown, setIsSearchingDeliveryDropdown] = useState(false);

  const {
    isLookingUp: isAutoLookingUpTrading,
    lookupError: tradingLookupError,
    setLookupError: setTradingLookupError,
    handleBlur: handleTradingPostcodeBlur,
  } = usePostcodeLookup({
    postcode: tradingPostcode,
    onSuccess: (result) => {
      setTradingPostcode(result.postcode);
      setTradingTown(result.city);
      setTradingAddressLine3(result.county);
    },
  });

  const {
    isLookingUp: isAutoLookingUpDelivery,
    lookupError: deliveryLookupError,
    setLookupError: setDeliveryLookupError,
    handleBlur: handleDeliveryPostcodeBlur,
  } = usePostcodeLookup({
    postcode: deliveryPostcode,
    disabled: sameDelivery,
    onSuccess: (result) => {
      setDeliveryPostcode(result.postcode);
      setDeliveryTown(result.city);
      setDeliveryAddressLine3(result.county);
    },
  });

  const isSearchingTrading = isSearchingTradingDropdown || isAutoLookingUpTrading;
  const isSearchingDelivery = isSearchingDeliveryDropdown || isAutoLookingUpDelivery;

  // Password fields
  const [registerPassword, setRegisterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isRegistering, setIsRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerSubmitted, setRegisterSubmitted] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'login') {
      setActiveTab('login');
    } else if (tab === 'register') {
      setActiveTab('register');
    }
  }, [searchParams]);

  const handleTradingLookup = async () => {
    const pc = tradingPostcode.trim();
    if (!pc) {
      setTradingLookupError('Please enter a UK postcode.');
      return;
    }
    setTradingLookupError(null);
    setTradingAddressOptions([]);
    setIsSearchingTradingDropdown(true);
    try {
      const result = await findUkAddresses(pc);
      if (!result.success) {
        setTradingLookupError(result.error || 'Invalid postcode. Please check and try again.');
      } else {
        if (result.postcode) setTradingPostcode(result.postcode);
        if (result.addresses.length > 0) {
          setTradingAddressOptions(result.addresses);
        } else {
          if (result.city) setTradingTown(result.city);
          if (result.county) setTradingAddressLine3(result.county);
        }
      }
    } catch {
      setTradingLookupError('Invalid postcode. Please check and try again.');
    } finally {
      setIsSearchingTradingDropdown(false);
    }
  };

  const handleDeliveryLookup = async () => {
    const pc = deliveryPostcode.trim();
    if (!pc) {
      setDeliveryLookupError('Please enter a UK postcode.');
      return;
    }
    setDeliveryLookupError(null);
    setDeliveryAddressOptions([]);
    setIsSearchingDeliveryDropdown(true);
    try {
      const result = await findUkAddresses(pc);
      if (!result.success) {
        setDeliveryLookupError(result.error || 'Invalid postcode. Please check and try again.');
      } else {
        if (result.postcode) setDeliveryPostcode(result.postcode);
        if (result.addresses.length > 0) {
          setDeliveryAddressOptions(result.addresses);
        } else {
          if (result.city) setDeliveryTown(result.city);
          if (result.county) setDeliveryAddressLine3(result.county);
        }
      }
    } catch {
      setDeliveryLookupError('Invalid postcode. Please check and try again.');
    } finally {
      setIsSearchingDeliveryDropdown(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);

    try {
      const result = await tradeSignInAction(
        { email: loginEmail, password: loginPassword },
        redirectPath
      );

      if (result.error) {
        setLoginError(result.error);
        setIsLoggingIn(false);
      } else if (result.redirectUrl) {
        router.push(result.redirectUrl);
        router.refresh();
      }
    } catch {
      setLoginError('An unexpected connection error occurred. Please try again.');
      setIsLoggingIn(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterError(null);

    if (!tradingAddressLine1.trim()) {
      setRegisterError('Please enter Address line 1 for your trading address.');
      return;
    }

    if (!tradingPostcode.trim()) {
      setRegisterError('Please enter a postcode for your trading address.');
      return;
    }

    if (!sameDelivery) {
      if (!deliveryAddressLine1.trim()) {
        setRegisterError('Please enter Address line 1 for your delivery address.');
        return;
      }
      if (!deliveryPostcode.trim()) {
        setRegisterError('Please enter a postcode for your delivery address.');
        return;
      }
    }

    if (registerPassword.length < 6) {
      setRegisterError('Password must be at least 6 characters long.');
      return;
    }

    if (registerPassword !== confirmPassword) {
      setRegisterError('Passwords do not match.');
      return;
    }

    setIsRegistering(true);

    try {
      const result = await tradeSignUpAction({
        businessName,
        contactName,
        telephone,
        email,
        businessType: retailType,
        tradingAddressLine1,
        tradingAddressLine2,
        tradingAddressLine3,
        tradingTown,
        tradingPostcode,
        tradingAddress: [
          tradingAddressLine1,
          tradingAddressLine2,
          tradingAddressLine3,
          tradingTown,
          tradingPostcode,
        ]
          .filter(Boolean)
          .join(', '),
        postcode: tradingPostcode,
        symbolGroup,
        sameDelivery,
        deliveryAddressLine1: sameDelivery ? '' : deliveryAddressLine1,
        deliveryAddressLine2: sameDelivery ? '' : deliveryAddressLine2,
        deliveryAddressLine3: sameDelivery ? '' : deliveryAddressLine3,
        deliveryTown: sameDelivery ? '' : deliveryTown,
        deliveryPostcode: sameDelivery ? '' : deliveryPostcode,
        deliveryAddress: sameDelivery
          ? ''
          : [
              deliveryAddressLine1,
              deliveryAddressLine2,
              deliveryAddressLine3,
              deliveryTown,
              deliveryPostcode,
            ]
              .filter(Boolean)
              .join(', '),
        vatNumber: null,
        companyNumber: null,
        notes,
        password: registerPassword,
        repVisit,
      });

      setIsRegistering(false);

      if (result.error) {
        setRegisterError(result.error);
      } else {
        setRegisterSubmitted(true);
      }
    } catch {
      setRegisterError('Unable to submit your application. Please check your connection.');
      setIsRegistering(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotLoading(true);

    try {
      const result = await forgotPasswordAction({ email: forgotEmail });
      setForgotLoading(false);

      if (result.error) {
        setForgotError(result.error);
      } else {
        setForgotSuccess(true);
      }
    } catch {
      setForgotError('Could not send reset link. Please try again later.');
      setForgotLoading(false);
    }
  };

  return (
    <div className="bg-[#F4F5FA] min-h-screen py-3 sm:py-6 lg:py-10 px-2.5 sm:px-6 lg:px-8 font-sans text-ink">
      <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-[42%_58%] gap-4 sm:gap-5 lg:gap-6 items-stretch">
        {/* Left: Brand panel (navy #1D1650, rounded card matching reference) */}
        <aside className="bg-[#1D1650] text-white rounded-[18px] sm:rounded-[22px] p-5 sm:p-7 lg:p-10 flex flex-col gap-4 sm:gap-5 shadow-md relative overflow-hidden">
          {/* 1. Logo (desktop) */}
          <Link href="/" aria-label="Bits N Bobs home" className="hidden lg:inline-block self-start">
            <Image
              src="/images/logo.png"
              alt="Bits 'N' Bobs"
              width={160}
              height={48}
              className="h-11 w-auto block"
              priority
            />
          </Link>

          {/* 2. Heading "For retailers and wholesale" with yellow highlight */}
          <h1 className="m-0 text-[28px] sm:text-[36px] lg:text-[42px] leading-[1.06] font-extrabold font-stretch-112 text-white tracking-[-0.01em]">
            For retailers{' '}
            <span className="block text-brand-yellow">and wholesale</span>
          </h1>

          {/* 3. Subtext */}
          <p className="m-0 text-[14px] sm:text-[16px] leading-[1.5] text-white/90">
            For convenience stores, corner shops, CTNs, post offices and
            independent retailers.
          </p>

          {/* 4. 3 yellow tick points */}
          <ul className="m-0 p-0 list-none flex flex-col gap-2.5 sm:gap-3">
            <li className="flex gap-2.5 sm:gap-3 items-center text-[14px] sm:text-[16px] text-white leading-snug font-semibold">
              <span
                aria-hidden="true"
                className="w-6 h-6 min-w-[24px] rounded-full bg-brand-yellow text-ink flex items-center justify-center font-black text-[13px] flex-none"
              >
                ✓
              </span>
              <span>Trade prices</span>
            </li>
            <li className="flex gap-2.5 sm:gap-3 items-center text-[14px] sm:text-[16px] text-white leading-snug font-semibold">
              <span
                aria-hidden="true"
                className="w-6 h-6 min-w-[24px] rounded-full bg-brand-yellow text-ink flex items-center justify-center font-black text-[13px] flex-none"
              >
                ✓
              </span>
              <span>All products sold in trade packs of 6</span>
            </li>
            <li className="flex gap-2.5 sm:gap-3 items-center text-[14px] sm:text-[16px] text-white leading-snug font-semibold">
              <span
                aria-hidden="true"
                className="w-6 h-6 min-w-[24px] rounded-full bg-brand-yellow text-ink flex items-center justify-center font-black text-[13px] flex-none"
              >
                ✓
              </span>
              <span>Free delivery on orders of £150 or more</span>
            </li>
          </ul>

          {/* 5. Stand photo */}
          <figure className="m-0 w-full rounded-[14px] sm:rounded-[16px] overflow-hidden leading-none shadow-xl bg-white/5 border border-white/10">
            <Image
              src="/images/stand.jpg"
              alt="A Bits N Bobs display stand full of hanging packs in a shop"
              width={1217}
              height={1292}
              sizes="(max-width: 1024px) 100vw, 480px"
              style={{
                width: '100%',
                height: 'auto',
                aspectRatio: '1217 / 1292',
              }}
              className="block w-full h-auto object-cover rounded-[14px] sm:rounded-[16px]"
              priority
            />
          </figure>

          {/* 6. 3 numbered steps */}
          <ol className="m-0 p-0 list-none flex flex-col gap-2 sm:gap-2.5 pt-0.5">
            <li className="flex items-center gap-2.5 sm:gap-3 text-[14px] sm:text-[16px] text-white leading-snug">
              <span className="w-6 h-6 rounded-full bg-brand-yellow text-ink text-[12px] font-extrabold flex items-center justify-center flex-none">
                01
              </span>
              <span className="font-bold">Become a stockist</span>
            </li>
            <li className="flex items-center gap-2.5 sm:gap-3 text-[14px] sm:text-[16px] text-white leading-snug">
              <span className="w-6 h-6 rounded-full bg-brand-yellow text-ink text-[12px] font-extrabold flex items-center justify-center flex-none">
                02
              </span>
              <span className="font-bold">Order a fully stocked stand</span>
            </li>
            <li className="flex items-center gap-2.5 sm:gap-3 text-[14px] sm:text-[16px] text-white leading-snug">
              <span className="w-6 h-6 rounded-full bg-brand-yellow text-ink text-[12px] font-extrabold flex items-center justify-center flex-none">
                03
              </span>
              <span className="font-bold">Reorder packs of 6</span>
            </li>
          </ol>
        </aside>

        {/* Right: White Rounded Form Card */}
        <main className="bg-white rounded-[18px] sm:rounded-[22px] border border-line/80 shadow-sm p-4 sm:p-7 lg:p-10 flex flex-col justify-between min-w-0">
          <div className="w-full flex flex-col gap-5 sm:gap-6">
            {/* Segmented Tab Switcher (solid navy active pill matching reference) */}
            <div
              role="tablist"
              aria-label="Account"
              className="grid grid-cols-2 bg-[#F3F4F8] rounded-xl p-1 border border-line/60 max-w-[460px] mx-auto w-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'login'}
                onClick={() => {
                  setActiveTab('login');
                  setShowForgot(false);
                }}
                className={`h-11 px-2 border-0 rounded-[9px] font-sans font-bold text-[12px] sm:text-[15px] cursor-pointer transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'login'
                    ? 'bg-[#1D1650] text-white shadow-sm'
                    : 'bg-transparent text-ink hover:text-navy-deep'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="shrink-0" aria-hidden="true">
                  <rect x="4" y="10" width="16" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <span>Trade Login</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'register'}
                onClick={() => {
                  setActiveTab('register');
                  setShowForgot(false);
                }}
                className={`h-11 px-2 border-0 rounded-[9px] font-sans font-bold text-[12px] sm:text-[15px] cursor-pointer transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'register'
                    ? 'bg-[#1D1650] text-white shadow-sm'
                    : 'bg-transparent text-ink hover:text-navy-deep'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="shrink-0" aria-hidden="true">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>Become a Stockist</span>
              </button>
            </div>

          {showForgot ? (
            /* Forgot Password Sub-View */
            <div className="flex flex-col gap-6">
              <div>
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="inline-flex items-center gap-1.5 text-[14px] font-bold text-muted hover:text-ink cursor-pointer border-0 bg-transparent p-0 mb-3"
                >
                  ← Back to trade login
                </button>
                <h2 className="m-0 text-[32px] font-extrabold font-stretch-108 text-navy-deep">
                  Reset trade password
                </h2>
                <p className="mt-2 mb-0 text-[16px] text-muted">
                  Enter your registered trade account email and we will send you a password reset link.
                </p>
              </div>

              {forgotError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-danger text-[14px] font-medium">
                  {forgotError}
                </div>
              )}

              {forgotSuccess ? (
                <div className="p-5 rounded-2xl bg-green-50 border border-green-200 text-success flex flex-col gap-2">
                  <span className="font-bold text-[16px]">✓ Reset link sent</span>
                  <p className="m-0 text-[14px] text-text-2">
                    If an account exists for <strong>{forgotEmail}</strong>, we have sent instructions to reset your password.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgot(false);
                      setForgotSuccess(false);
                    }}
                    className="mt-3 text-left font-bold text-brand-navy hover:underline text-[14px] border-0 bg-transparent p-0 cursor-pointer"
                  >
                    Return to trade sign in
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
                  <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                    Email address
                    <input
                      type="email"
                      name="email"
                      required
                      autoComplete="email username"
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="shop@retailer.co.uk"
                      className="h-12 border border-field-border rounded-[10px] px-3.5 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={forgotLoading}
                    className="mt-2 h-14 border-0 rounded-xl bg-brand-navy hover:bg-[#231b64] text-white font-sans font-extrabold text-[17px] cursor-pointer shadow-sm transition-colors disabled:opacity-60"
                  >
                    {forgotLoading ? 'Sending email...' : 'Send reset link'}
                  </button>
                </form>
              )}
            </div>
          ) : activeTab === 'login' ? (
            /* Login Tab */
            <div className="flex flex-col gap-6">
              <div>
                <h2 className="m-0 text-[32px] font-extrabold font-stretch-108 text-navy-deep">
                  Trade account login
                </h2>
                <p className="mt-2 mb-0 text-[16px] text-muted">
                  Sign in with your approved retail account to see wholesale
                  prices and reorder in one click.
                </p>
              </div>

              {resetSuccess && (
                <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-success text-[14px] font-bold">
                  ✓ Your password has been updated. You can now sign in below.
                </div>
              )}

              {errorParam === 'suspended' && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-danger text-[14px] font-medium">
                  Your trade account is not active or has been suspended. Please call 0161 839 5050 for assistance.
                </div>
              )}

              {loginError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-danger text-[14px] font-medium">
                  {loginError}
                </div>
              )}

              <form onSubmit={handleLogin} className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                  Email address
                  <input
                    type="email"
                    name="email"
                    required
                    autoComplete="username email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="shop@retailer.co.uk"
                    className="h-12 border border-field-border rounded-[10px] px-3.5 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                  Password
                  <div className="relative flex items-center">
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      name="password"
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full h-12 border border-field-border rounded-[10px] pl-3.5 pr-11 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 p-1.5 text-muted hover:text-navy-deep border-0 bg-transparent cursor-pointer flex items-center justify-center transition-colors"
                    >
                      {showLoginPassword ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
                    </button>
                  </div>
                </label>

                <div className="flex justify-between items-center text-[14px]">
                  <label className="flex items-center gap-2 cursor-pointer text-muted">
                    <input
                      type="checkbox"
                      defaultChecked
                      className="w-4 h-4 accent-brand-navy rounded"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(loginEmail);
                      setShowForgot(true);
                    }}
                    className="font-bold text-brand-navy hover:underline border-0 bg-transparent p-0 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="mt-2 h-14 border-0 rounded-xl bg-brand-red hover:bg-[#c9000b] text-white font-sans font-extrabold text-[17px] cursor-pointer shadow-sm transition-colors disabled:opacity-60"
                >
                  {isLoggingIn ? 'Signing in...' : 'Sign in to trade shop'}
                </button>
              </form>
            </div>
          ) : registerSubmitted ? (
            /* Registration confirmation */
            <div className="flex flex-col items-center justify-center text-center gap-4 py-8">
              <div className="w-16 h-16 rounded-full bg-success text-white flex items-center justify-center text-2xl font-bold">
                ✓
              </div>
              <h2 className="m-0 text-[30px] font-extrabold text-navy-deep">
                Application received!
              </h2>
              <p className="text-[16px] text-text-2 leading-relaxed max-w-md">
                Thank you, {businessName.trim() || 'retailer'}. Your application has been received. We&apos;ll review it and email you at <strong>{email}</strong> as soon as your trade account is approved. Need it sooner? Call us on{' '}
                <a
                  href="tel:01618395050"
                  className="text-brand-navy hover:underline font-bold whitespace-nowrap"
                >
                  0161 839 5050
                </a>
                .
              </p>
              <div className="flex flex-col sm:flex-row gap-3 mt-4 w-full justify-center">
                <Link
                  href="/shop"
                  className="h-12 px-6 rounded-xl bg-brand-navy text-white font-bold text-[15px] flex items-center justify-center no-underline hover:bg-[#231b64] transition-colors shadow-sm"
                >
                  Continue shopping
                </Link>
                <Link
                  href="/"
                  className="h-12 px-6 rounded-xl bg-surface text-ink font-bold text-[15px] flex items-center justify-center no-underline hover:bg-line transition-colors"
                >
                  Back to home page
                </Link>
              </div>
            </div>
          ) : (
            /* Become a Stockist Tab */
            <>
              <div className="text-center lg:text-left">
                <h2 className="m-0 text-[24px] sm:text-[30px] lg:text-[32px] font-extrabold font-stretch-108 text-navy-deep leading-tight">
                  Tell us about your shop
                </h2>
                <p className="mt-1.5 mb-0 text-[14px] sm:text-[15px] text-muted">
                  We check every application and email you as soon as your account
                  is approved.
                </p>
              </div>

              {registerError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-danger text-[14px] font-medium">
                  {registerError}
                </div>
              )}

              <form
                onSubmit={handleRegister}
                className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4"
              >
                {/* 1. Store name (left) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Store name
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 9l2-5h14l2 5" />
                        <path d="M3 9v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9" />
                        <path d="M9 21V13h6v8" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      required
                      name="organization"
                      autoComplete="organization"
                      placeholder="Station Road Convenience"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 2. Full name (right) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Full name
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      required
                      name="name"
                      autoComplete="name"
                      placeholder="First and last name"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 3. Address line 1 (left) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Address line 1
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      required
                      name="address-line1"
                      autoComplete="address-line1"
                      placeholder="Building name, shop number, or street"
                      value={tradingAddressLine1}
                      onChange={(e) => {
                        setTradingAddressLine1(e.target.value);
                        if (tradingLookupError) setTradingLookupError(null);
                      }}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 4. Address line 2 (right) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Address line 2 (optional)
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 10.5L12 3l9 7.5V21H3V10.5z" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      name="address-line2"
                      autoComplete="address-line2"
                      placeholder="Unit, suite, floor, etc."
                      value={tradingAddressLine2}
                      onChange={(e) => {
                        setTradingAddressLine2(e.target.value);
                        if (tradingLookupError) setTradingLookupError(null);
                      }}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 5. Address line 3 (left) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Address line 3 (optional)
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="4" y="4" width="16" height="16" rx="2" />
                        <path d="M9 8h1M14 8h1M9 12h1M14 12h1M9 16h6" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      name="address-line3"
                      autoComplete="address-line3"
                      placeholder="Area, district or estate"
                      value={tradingAddressLine3}
                      onChange={(e) => {
                        setTradingAddressLine3(e.target.value);
                        if (tradingLookupError) setTradingLookupError(null);
                      }}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 6. Town or city (right) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Town or city
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      required
                      name="address-level2"
                      autoComplete="address-level2"
                      placeholder="e.g. Manchester"
                      value={tradingTown}
                      onChange={(e) => {
                        setTradingTown(e.target.value);
                        if (tradingLookupError) setTradingLookupError(null);
                      }}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 7. Postcode + Find address (left) */}
                <div className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  <label htmlFor="trading-postcode">Postcode</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1 flex items-center min-w-0">
                      <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <path d="m3 7 9 6 9-6" />
                        </svg>
                      </span>
                      <input
                        id="trading-postcode"
                        type="text"
                        name="postal-code"
                        autoComplete="postal-code"
                        required
                        placeholder="e.g. M1 1AE"
                        value={tradingPostcode}
                        onChange={(e) => {
                          setTradingPostcode(e.target.value.toUpperCase());
                          setTradingLookupError(null);
                        }}
                        onBlur={handleTradingPostcodeBlur}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleTradingLookup();
                          }
                        }}
                        className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-2.5 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy uppercase placeholder:normal-case"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleTradingLookup}
                      disabled={isSearchingTrading || !tradingPostcode.trim()}
                      className="h-11 px-3 sm:px-3.5 rounded-[10px] bg-brand-navy hover:bg-[#231b64] text-white font-sans font-bold text-[12px] sm:text-[13px] cursor-pointer shadow-sm transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {isSearchingTrading ? 'Finding...' : 'Find address'}
                    </button>
                  </div>
                </div>

                {tradingAddressOptions.length > 0 && (
                  <div className="col-span-full flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                    <label htmlFor="trading-address-select">Select trading address</label>
                    <select
                      id="trading-address-select"
                      defaultValue=""
                      onChange={(e) => {
                        const sel = tradingAddressOptions.find((a) => a.id === e.target.value);
                        if (!sel) return;
                        setTradingAddressLine1(sel.line1);
                        setTradingAddressLine2(sel.line2);
                        setTradingAddressLine3(sel.county);
                        setTradingTown(sel.town);
                        setTradingPostcode(sel.postcode);
                      }}
                      className="h-12 border border-brand-navy rounded-[10px] px-3.5 text-[14px] text-ink bg-[#F8F8FC] outline-none"
                    >
                      <option value="" disabled>
                        Choose an address ({tradingAddressOptions.length} found)...
                      </option>
                      {tradingAddressOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {tradingLookupError && (
                  <div className="col-span-full p-3 rounded-xl bg-amber-50 border border-amber-200 text-[#78350F] text-[13px] flex items-start justify-between gap-2 shadow-xs">
                    <div className="flex items-start gap-2">
                      <span className="text-[15px] leading-tight select-none">ℹ️</span>
                      <span className="leading-snug">{tradingLookupError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTradingLookupError(null)}
                      aria-label="Dismiss notice"
                      className="text-amber-800/60 hover:text-amber-900 text-sm font-bold border-0 bg-transparent cursor-pointer p-0 shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* 8. Email (right of Postcode on desktop) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Email
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="5" width="18" height="14" rx="2" />
                        <path d="m3 7 9 6 9-6" />
                      </svg>
                    </span>
                    <input
                      type="email"
                      required
                      name="email"
                      autoComplete="email"
                      placeholder="you@yourshop.co.uk"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 9. Phone (left) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Phone
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                    </span>
                    <input
                      type="tel"
                      required
                      name="tel"
                      autoComplete="tel"
                      placeholder="0161 123 4567"
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 10. Business Type (right) */}
                <label className="flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Type of retail business
                  <select
                    value={retailType}
                    onChange={(e) => setRetailType(e.target.value)}
                    className="w-full h-11 border border-field-border rounded-[10px] px-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                  >
                    <option>Convenience store</option>
                    <option>Corner shop</option>
                    <option>CTN (confectioner, tobacconist, newsagent)</option>
                    <option>Post office</option>
                    <option>Late-night shop</option>
                    <option>Other independent retailer</option>
                  </select>
                </label>

                {/* 11. Symbol Group (full width) */}
                <label className="col-span-full flex flex-col gap-1.5 text-[13px] font-bold text-ink">
                  Symbol group (optional)
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-muted pointer-events-none" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                        <line x1="7" y1="7" x2="7.01" y2="7" />
                      </svg>
                    </span>
                    <input
                      type="text"
                      placeholder="Nisa, SPAR, Premier, Costcutter, independent..."
                      value={symbolGroup}
                      onChange={(e) => setSymbolGroup(e.target.value)}
                      className="w-full h-11 border border-field-border rounded-[10px] pl-9 pr-3 font-sans font-normal text-[14px] sm:text-[15px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                  </div>
                </label>

                {/* 12. Delivery Same as Trading Checkbox */}
                <label className="col-span-full flex gap-2.5 items-center text-[15px] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={sameDelivery}
                    onChange={(e) => setSameDelivery(e.target.checked)}
                    className="w-5 h-5 accent-brand-navy rounded"
                  />
                  Delivery address is the same as trading address
                </label>

                {/* Delivery Address Section (when sameDelivery is false) */}
                {!sameDelivery && (
                  <div className="col-span-full flex flex-col gap-3.5 pt-2 border-t border-line/60">
                    <span className="text-[15px] font-bold text-navy-deep">
                      Delivery address
                    </span>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                      {/* Delivery Address line 1 */}
                      <label className="col-span-full flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                        Address line 1
                        <input
                          type="text"
                          required
                          name="shipping-address-line1"
                          autoComplete="shipping address-line1"
                          placeholder="Building name, unit number, or street"
                          value={deliveryAddressLine1}
                          onChange={(e) => {
                            setDeliveryAddressLine1(e.target.value);
                            if (deliveryLookupError) setDeliveryLookupError(null);
                          }}
                          className="h-12 border border-field-border rounded-[10px] px-3.5 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                        />
                      </label>

                      {/* Delivery Address line 2 (optional) */}
                      <label className="col-span-full flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                        Address line 2 (optional)
                        <input
                          type="text"
                          name="shipping-address-line2"
                          autoComplete="shipping address-line2"
                          placeholder="Unit, suite, floor, etc."
                          value={deliveryAddressLine2}
                          onChange={(e) => {
                            setDeliveryAddressLine2(e.target.value);
                            if (deliveryLookupError) setDeliveryLookupError(null);
                          }}
                          className="h-12 border border-field-border rounded-[10px] px-3.5 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                        />
                      </label>

                      {/* Delivery Address line 3 (optional) */}
                      <label className="col-span-full flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                        Address line 3 (optional)
                        <input
                          type="text"
                          name="shipping-address-line3"
                          autoComplete="shipping address-line3"
                          placeholder="Area, district or estate"
                          value={deliveryAddressLine3}
                          onChange={(e) => {
                            setDeliveryAddressLine3(e.target.value);
                            if (deliveryLookupError) setDeliveryLookupError(null);
                          }}
                          className="h-12 border border-field-border rounded-[10px] px-3.5 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                        />
                      </label>

                      {/* Delivery Town or city */}
                      <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                        Town or city
                        <input
                          type="text"
                          required
                          name="shipping-address-level2"
                          autoComplete="shipping address-level2"
                          placeholder="e.g. Manchester"
                          value={deliveryTown}
                          onChange={(e) => {
                            setDeliveryTown(e.target.value);
                            if (deliveryLookupError) setDeliveryLookupError(null);
                          }}
                          className="h-12 border border-field-border rounded-[10px] px-3.5 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                        />
                      </label>

                      {/* Delivery Postcode with Find postcode lookup */}
                      <div className="col-span-full flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label htmlFor="delivery-postcode">Postcode</label>
                          <span className="text-[12px] font-normal text-muted">
                            Enter your postcode to auto-fill city and county
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            id="delivery-postcode"
                            type="text"
                            required
                            name="shipping-postal-code"
                            autoComplete="shipping postal-code"
                            placeholder="e.g. M1 1AE"
                            value={deliveryPostcode}
                            onChange={(e) => {
                              setDeliveryPostcode(e.target.value.toUpperCase());
                              setDeliveryLookupError(null);
                            }}
                            onBlur={handleDeliveryPostcodeBlur}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleDeliveryLookup();
                              }
                            }}
                            className="flex-1 h-12 border border-field-border rounded-[10px] px-3.5 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy uppercase placeholder:normal-case"
                          />
                          <button
                            type="button"
                            onClick={handleDeliveryLookup}
                            disabled={isSearchingDelivery || !deliveryPostcode.trim()}
                            className="h-12 px-4 rounded-[10px] bg-brand-navy hover:bg-[#231b64] text-white font-sans font-bold text-[14px] cursor-pointer shadow-sm transition-colors disabled:opacity-50 whitespace-nowrap"
                          >
                            {isSearchingDelivery ? 'Finding...' : 'Find address'}
                          </button>
                        </div>
                      </div>

                      {deliveryAddressOptions.length > 0 && (
                        <div className="col-span-full flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                          <label htmlFor="delivery-address-select">Select delivery address</label>
                          <select
                            id="delivery-address-select"
                            defaultValue=""
                            onChange={(e) => {
                              const sel = deliveryAddressOptions.find((a) => a.id === e.target.value);
                              if (!sel) return;
                              setDeliveryAddressLine1(sel.line1);
                              setDeliveryAddressLine2(sel.line2);
                              setDeliveryAddressLine3(sel.county);
                              setDeliveryTown(sel.town);
                              setDeliveryPostcode(sel.postcode);
                            }}
                            className="h-12 border border-brand-navy rounded-[10px] px-3.5 text-[14px] text-ink bg-[#F8F8FC] outline-none"
                          >
                            <option value="" disabled>
                              Choose an address ({deliveryAddressOptions.length} found)...
                            </option>
                            {deliveryAddressOptions.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {deliveryLookupError && (
                        <div className="col-span-full p-3 rounded-xl bg-amber-50 border border-amber-200 text-[#78350F] text-[13px] flex items-start justify-between gap-2 shadow-xs">
                          <div className="flex items-start gap-2">
                            <span className="text-[15px] leading-tight select-none">ℹ️</span>
                            <span className="leading-snug">{deliveryLookupError}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDeliveryLookupError(null)}
                            aria-label="Dismiss notice"
                            className="text-amber-800/60 hover:text-amber-900 text-sm font-bold border-0 bg-transparent cursor-pointer p-0 shrink-0"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 10. Anything else we should know */}
                <label className="col-span-full flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                  Anything else we should know?
                  <textarea
                    placeholder="Number of stores, opening hours, products you are interested in"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="min-h-[88px] border border-field-border rounded-[10px] p-3 font-sans font-normal text-[16px] text-ink bg-white outline-none resize-y focus:border-brand-navy"
                  />
                </label>

                {/* 11. Create Password with Show/Hide Eye Toggle */}
                <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                  Create a password
                  <div className="relative flex items-center">
                    <input
                      type={showRegisterPassword ? 'text' : 'password'}
                      required
                      name="password"
                      autoComplete="new-password"
                      placeholder="At least 6 characters"
                      value={registerPassword}
                      onChange={(e) => setRegisterPassword(e.target.value)}
                      className="w-full h-12 border border-field-border rounded-[10px] pl-3.5 pr-11 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegisterPassword(!showRegisterPassword)}
                      aria-label={showRegisterPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 p-1.5 text-muted hover:text-navy-deep border-0 bg-transparent cursor-pointer flex items-center justify-center transition-colors"
                    >
                      {showRegisterPassword ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
                    </button>
                  </div>
                </label>

                {/* 12. Confirm Password with Show/Hide Eye Toggle */}
                <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-ink">
                  Confirm password
                  <div className="relative flex items-center">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      name="confirmPassword"
                      autoComplete="new-password"
                      placeholder="Repeat your password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full h-12 border border-field-border rounded-[10px] pl-3.5 pr-11 font-sans font-normal text-[16px] text-ink bg-white outline-none focus:border-brand-navy"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 p-1.5 text-muted hover:text-navy-deep border-0 bg-transparent cursor-pointer flex items-center justify-center transition-colors"
                    >
                      {showConfirmPassword ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
                    </button>
                  </div>
                </label>

                {/* 13. Sales Rep Checkbox */}
                <label className="col-span-full flex gap-2.5 items-start text-[15px] leading-snug cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={repVisit}
                    onChange={(e) => setRepVisit(e.target.checked)}
                    className="w-5 h-5 mt-0.5 accent-brand-navy rounded"
                  />
                  I would like a rep to visit about a display stand
                </label>

                {/* Submit button (red pill with paper-plane icon matching reference) */}
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="col-span-full h-12 sm:h-[52px] border-0 rounded-full bg-brand-red hover:bg-[#c9000b] text-white font-sans font-extrabold text-[15px] sm:text-[16px] cursor-pointer shadow-sm transition-colors mt-1 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                  <span>
                    {isRegistering ? 'Submitting application...' : 'Apply to become a stockist'}
                  </span>
                </button>
              </form>
            </>
          )}

          <div className="border-t border-line pt-4 mt-6 flex flex-wrap justify-between items-center gap-3 text-[14px]">
            <span className="text-muted">Only buying one or two items?</span>
            <Link href="/shop" className="font-bold text-navy-deep hover:text-brand-red no-underline transition-colors">
              Continue as a guest →
            </Link>
          </div>
        </div>
      </main>
    </div>
    </div>
  );
}
