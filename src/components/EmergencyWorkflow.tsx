
'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MapPin,
  ShieldCheck,
  MessageCircle,
  Smartphone,
  LoaderCircle,
  Copy,
} from 'lucide-react';

type LocationStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

export default function EmergencyWorkflow() {
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  const [includeLocation, setIncludeLocation] = useState(false);
  const [locationStatus, setLocationStatus] =
    useState<LocationStatus>('idle');

  const [locationLink, setLocationLink] = useState('');

  const [message, setMessage] = useState(
    'I may need assistance. Please contact me when it is safe to do so. If I do not respond, please follow the safety arrangements we discussed.'
  );

  const [confirmed, setConfirmed] = useState(false);
  const [handoffLog, setHandoffLog] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Prevent an old location request from updating state
  // after the user has withdrawn location consent.
  const locationRequestId = useRef(0);

  /**
   * Normalise Zimbabwean phone numbers.
   *
   * Examples:
   * 0771234567     -> 263771234567
   * 771234567      -> 263771234567
   * +263771234567  -> 263771234567
   *
   * International numbers should include their country code.
   */
  const normalisePhone = (phone: string): string => {
    let digits = phone.replace(/\D/g, '');

    if (digits.startsWith('00')) {
      digits = digits.slice(2);
    }

    if (digits.startsWith('0')) {
      digits = `263${digits.slice(1)}`;
    } else if (digits.startsWith('7') && digits.length === 9) {
      digits = `263${digits}`;
    }

    return digits;
  };

  const cleanPhone = normalisePhone(contactPhone);

  const isValidPhone =
    /^\d{8,15}$/.test(cleanPhone);

  const draftedMessage = includeLocation && locationLink
    ? `${message}\n\nApproximate location:\n${locationLink}`
    : message;

  /**
   * Reset confirmation whenever the user changes
   * information that will be shared.
   */
  const resetConfirmation = () => {
    setConfirmed(false);
    setHandoffLog(null);
    setCopied(false);
  };

  /**
   * Retrieve location only after the user explicitly
   * enables the location checkbox.
   */
  const toggleLocation = (checked: boolean) => {
    resetConfirmation();

    // Invalidate any previous location request.
    locationRequestId.current += 1;

    const requestId = locationRequestId.current;

    setIncludeLocation(checked);
    setLocationLink('');

    if (!checked) {
      setLocationStatus('idle');
      return;
    }

    if (!navigator.geolocation) {
      setLocationStatus('error');
      return;
    }

    setLocationStatus('loading');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (locationRequestId.current !== requestId) {
          return;
        }

        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        const link = `https://www.google.com/maps?q=${latitude},${longitude}`;

        setLocationLink(link);
        setLocationStatus('success');
        setConfirmed(false);
      },

      () => {
        if (locationRequestId.current !== requestId) {
          return;
        }

        setLocationLink('');
        setLocationStatus('error');
        setConfirmed(false);
      },

      {
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  /**
   * Copy the reviewed emergency message.
   */
  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(draftedMessage);

      setCopied(true);
      setHandoffLog(
        'Message copied to clipboard. You can paste it into your chosen messaging application.'
      );
    } catch {
      setCopied(false);
      setHandoffLog(
        'Unable to access the clipboard. Please select and copy the message manually.'
      );
    }
  };

  /**
   * Validate information before opening a messaging app.
   */
  const validateHandoff = (): boolean => {
    if (!isValidPhone) {
      setHandoffLog(
        'Please enter a valid phone number, including its country code where required.'
      );
      return false;
    }

    if (!message.trim()) {
      setHandoffLog(
        'Please enter an emergency message before continuing.'
      );
      return false;
    }

    if (!confirmed) {
      setHandoffLog(
        'Please review the message and confirm before continuing.'
      );
      return false;
    }

    if (
      includeLocation &&
      locationStatus === 'loading'
    ) {
      setHandoffLog(
        'Please wait for the location request to finish, or turn off location sharing.'
      );
      return false;
    }

    return true;
  };

  /**
   * Open WhatsApp with a prepared message.
   *
   * The user must still press Send inside WhatsApp.
   */
  const handleOpenWhatsApp = () => {
    if (!validateHandoff()) return;

    const url =
      `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
        draftedMessage
      )}`;

    setHandoffLog(
      'WhatsApp handoff requested. Check the recipient and message in WhatsApp, then press Send yourself. Delivery has not been confirmed.'
    );

    window.open(url, '_blank', 'noopener,noreferrer');
  };

  /**
   * Open the device's SMS application.
   *
   * The user must still press Send in the SMS application.
   */
  const handleOpenSMS = () => {
    if (!validateHandoff()) return;

    const url =
      `sms:${cleanPhone}?body=${encodeURIComponent(
        draftedMessage
      )}`;

    setHandoffLog(
      'SMS handoff requested. Review the recipient and message in your messaging application, then press Send yourself. Delivery has not been confirmed.'
    );

    window.location.href = url;
  };

  return (
    <div className="space-y-4">

      {/* Safety information */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-xs text-amber-200 space-y-2">

        <div className="font-semibold flex items-center gap-2 text-amber-300 text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Survivor-Controlled Emergency Assistance
        </div>

        <p className="leading-relaxed text-amber-100/90">
          You remain in control. SafeSpace does not automatically
          contact anyone, send messages, report incidents or share
          your location.
        </p>

        <p className="leading-relaxed text-amber-100/80">
          Opening a messaging application does not mean that a
          message has been delivered. You must review and send it
          yourself.
        </p>

      </div>

      {/* Contact details */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">

        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Trusted Contact
        </div>

        {/* Contact name */}
        <div>
          <label
            htmlFor="emergency-contact-name"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Contact Name (Optional)
          </label>

          <input
            id="emergency-contact-name"
            type="text"
            value={contactName}
            onChange={(e) => {
              setContactName(e.target.value);
              resetConfirmation();
            }}
            placeholder="Enter trusted contact name"
            maxLength={80}
            autoComplete="off"
            className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl px-4 py-3 text-sm text-white"
          />
        </div>

        {/* Phone number */}
        <div>
          <label
            htmlFor="emergency-contact-phone"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Trusted Contact Number
          </label>

          <input
            id="emergency-contact-phone"
            type="tel"
            inputMode="tel"
            value={contactPhone}
            onChange={(e) => {
              setContactPhone(e.target.value);
              resetConfirmation();
            }}
            placeholder="+263 77 123 4567"
            autoComplete="off"
            className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl px-4 py-3 text-sm text-white"
          />

          <p className="text-[11px] text-slate-500 mt-1.5">
            Zimbabwean numbers beginning with 07 are
            automatically converted to the 263 country code.
            Other international numbers should include their
            country code.
          </p>

          {contactPhone.trim() !== '' && !isValidPhone && (
            <p className="text-xs text-rose-400 mt-2">
              Please check the phone number.
            </p>
          )}

          {contactName.trim() !== '' && (
            <p className="text-xs text-slate-400 mt-2">
              Contact: {contactName}
            </p>
          )}
        </div>

        <div className="border-t border-slate-800" />

        {/* Location consent */}
        <div className="space-y-3">

          <div className="font-semibold text-sm text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-sky-400" />
            Optional Location Sharing
          </div>

          <label className="flex items-start gap-3 bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 text-xs text-slate-300 cursor-pointer">

            <input
              type="checkbox"
              checked={includeLocation}
              onChange={(e) => toggleLocation(e.target.checked)}
              className="mt-0.5 rounded border-slate-700 accent-sky-500"
            />

            <span className="leading-relaxed">
              I voluntarily agree to retrieve my current location
              and include its map link in the message I review.
            </span>

          </label>

          {includeLocation && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">

              {locationStatus === 'loading' && (
                <div className="flex items-center gap-2 text-xs text-sky-300">
                  <LoaderCircle className="w-4 h-4 animate-spin" />
                  Retrieving your location...
                </div>
              )}

              {locationStatus === 'success' && (
                <div className="space-y-2">

                  <p className="flex items-center gap-2 text-xs text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    Location retrieved successfully.
                  </p>

                  <a
                    href={locationLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-sky-400 underline break-all"
                  >
                    View location on map
                  </a>

                  <p className="text-[11px] text-slate-500">
                    The map link will only be included in the
                    message preview while location sharing remains
                    enabled.
                  </p>

                </div>
              )}

              {locationStatus === 'error' && (
                <p className="text-xs text-amber-300 leading-relaxed">
                  Your location could not be retrieved. No location
                  link will be attached. You can continue without
                  sharing your location or try again.
                </p>
              )}

            </div>
          )}

        </div>

        <div className="border-t border-slate-800" />

        {/* Message editor */}
        <div className="space-y-2">

          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="emergency-message"
              className="block text-xs font-medium text-slate-300"
            >
              Emergency Message
            </label>

            <span className="text-[10px] text-slate-500">
              Editable
            </span>
          </div>

          <textarea
            id="emergency-message"
            rows={5}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              resetConfirmation();
            }}
            maxLength={1500}
            placeholder="Write a message explaining the assistance you need..."
            className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 focus:outline-none rounded-xl p-3.5 text-xs text-slate-200 leading-relaxed resize-y"
          />

          <p className="text-[10px] text-slate-500 text-right">
            {message.length}/1500 characters
          </p>

        </div>

        {/* Final preview */}
        <div className="space-y-2">

          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium text-slate-300">
              Final Message Preview
            </label>

            <button
              type="button"
              onClick={handleCopyMessage}
              disabled={!draftedMessage.trim()}
              className="flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 disabled:opacity-40"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied' : 'Copy'}
            </button>

          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
            {draftedMessage}
          </div>

          <p className="text-[11px] text-slate-500">
            Recipient: {contactName.trim() || 'Not specified'}
            {isValidPhone ? ` · ${cleanPhone}` : ' · Number not validated'}
          </p>

        </div>

        {/* Consent confirmation */}
        <label className="flex items-start gap-3 bg-emerald-950/25 border border-emerald-800/40 rounded-xl p-3 text-xs text-emerald-200 cursor-pointer">

          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => {
              setConfirmed(e.target.checked);
              setHandoffLog(null);
            }}
            className="mt-0.5 rounded border-slate-700 accent-emerald-500"
          />

          <span className="flex items-center gap-1.5 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            I have reviewed the recipient and complete message,
            including any location information, and I choose to
            open my messaging application.
          </span>

        </label>

        {/* Messaging actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">

          <button
            type="button"
            disabled={!confirmed || !isValidPhone || !message.trim() || locationStatus === 'loading'}
            onClick={handleOpenWhatsApp}
            className="min-h-[46px] px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            Open WhatsApp
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!confirmed || !isValidPhone || !message.trim() || locationStatus === 'loading'}
            onClick={handleOpenSMS}
            className="min-h-[46px] px-4 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Smartphone className="w-4 h-4" />
            Open SMS App
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

        </div>

      </div>

      {/* Handoff feedback */}
      {handoffLog && (
        <div className="bg-emerald-950/35 border border-emerald-700/60 rounded-2xl p-3.5 text-xs text-emerald-200 flex items-start gap-2.5">

          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />

          <span className="leading-relaxed">
            {handoffLog}
          </span>

        </div>
      )}

      {/* Privacy reminder */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5">

        <p className="text-[11px] text-slate-400 leading-relaxed">
          <strong className="text-slate-300">
            Privacy reminder:
          </strong>{' '}
          Location sharing and messaging may expose information
          through your device, messaging account, network or
          recipient. Only proceed if it is safe for you to do so.
          You can choose not to share your location or send a
          message.
        </p>

      </div>

    </div>
  );
}
