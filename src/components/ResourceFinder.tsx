
'use client';

import React, { useMemo, useState } from 'react';
import {
  Phone,
  MapPin,
  Search,
  WifiOff,
  Clock,
  ShieldCheck,
  X,
  Headphones,
} from 'lucide-react';

import { ZIMBABWE_DIRECTORY } from '@/data/zimbabweDirectory';

const CATEGORIES = [
  'All',
  'Emergency',
  'Shelter',
  'Legal',
  'Medical',
  'Counselling',
  'Child Protection',
] as const;

type Category = (typeof CATEGORIES)[number];

export default function ResourceFinder() {
  const [selectedCategory, setSelectedCategory] =
    useState<Category>('All');

  const [search, setSearch] = useState('');

  // ------------------------------------------
  // NORMALISE SEARCH TEXT
  // ------------------------------------------

  const normalise = (value: unknown): string => {
    if (typeof value !== 'string') return '';
    return value.trim().toLowerCase();
  };

  // ------------------------------------------
  // FILTER ORGANISATIONS
  // ------------------------------------------

  const filtered = useMemo(() => {
    const query = normalise(search);

    return ZIMBABWE_DIRECTORY.filter((org) => {
      const matchesCategory =
        selectedCategory === 'All' ||
        normalise(org.category) === normalise(selectedCategory);

      const searchableText = [
        org.name,
        org.category,
        org.locations,
        org.services,
        org.phone,
        org.hours,
        ...(Array.isArray(org.channels) ? org.channels : []),
      ]
        .map(normalise)
        .join(' ');

      const matchesSearch =
        query === '' || searchableText.includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [selectedCategory, search]);

  // ------------------------------------------
  // PHONE NUMBER VALIDATION
  // ------------------------------------------

  const getPhoneLink = (phone: string | undefined) => {
    if (!phone) return null;

    const cleaned = phone.replace(/[^\d+]/g, '');

    // Only allow a leading + and digits.
    if (!/^\+?\d{7,15}$/.test(cleaned)) {
      return null;
    }

    return `tel:${cleaned}`;
  };

  // ------------------------------------------
  // CLEAR SEARCH
  // ------------------------------------------

  const clearSearch = () => {
    setSearch('');
    setSelectedCategory('All');
  };

  // ------------------------------------------
  // MAIN UI
  // ------------------------------------------

  return (
    <section className="space-y-5">

      {/* HEADER */}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">

        <div>
          <h2 className="text-xl font-bold text-white">
            Zimbabwe Support Directory
          </h2>

          <p className="mt-1 text-sm text-slate-400">
            Find organisations that provide assistance and support.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          Survivor-centred support
        </div>
      </div>

      {/* OFFLINE STATUS STRIP */}

      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-800/50 bg-emerald-950/35 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">

        <div className="flex items-center gap-3">

          <div className="rounded-lg bg-emerald-500/10 p-2">
            <WifiOff className="h-5 w-5 text-emerald-400" />
          </div>

          <div>
            <p className="text-sm font-semibold text-emerald-300">
              Offline Support Directory
            </p>

            <p className="text-xs text-emerald-200/70">
              Saved directory information can be viewed without internet access.
            </p>
          </div>
        </div>

        <span className="w-fit rounded-full bg-emerald-900/60 px-3 py-1 text-xs font-semibold text-emerald-200">
          {filtered.length} {filtered.length === 1 ? 'Result' : 'Results'}
        </span>
      </div>

      {/* SEARCH */}

      <div className="relative">

        <Search className="absolute left-4 top-3.5 h-4 w-4 text-slate-400" />

        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search organisations, cities or support services..."
          aria-label="Search support organisations"
          className="w-full rounded-2xl border border-slate-800 bg-slate-900/90 py-3 pl-11 pr-12 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
        />

        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-4 top-3.5 text-slate-400 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* CATEGORY FILTERS */}

      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Filter by support category
        </p>

        <div className="flex gap-2 overflow-x-auto pb-2">

          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                aria-pressed={active}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* RESULTS */}

      <div className="space-y-3">

        {filtered.length === 0 ? (

          /* EMPTY STATE */

          <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 px-5 py-12 text-center">

            <Search className="mx-auto mb-4 h-10 w-10 text-slate-500" />

            <h3 className="text-base font-semibold text-white">
              No support organisations found
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm text-slate-400">
              We could not find an organisation matching your search.
              Try another location, service or category.
            </p>

            <button
              type="button"
              onClick={clearSearch}
              className="mt-5 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500"
            >
              Clear filters
            </button>
          </div>

        ) : (

          /* ORGANISATION CARDS */

          filtered.map((org) => {
            const phoneLink = getPhoneLink(org.phone);

            return (
              <article
                key={org.id}
                className="space-y-3 rounded-2xl border border-slate-800/90 bg-slate-900/90 p-4 transition hover:border-slate-700 sm:p-5"
              >

                {/* ORGANISATION NAME AND CATEGORY */}

                <div className="flex items-start justify-between gap-3">

                  <div className="min-w-0">

                    <span className="inline-block rounded-full border border-sky-500/25 bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                      {org.category || 'Support'}
                    </span>

                    <h3 className="mt-2 break-words text-base font-semibold text-white">
                      {org.name || 'Support Organisation'}
                    </h3>
                  </div>

                  {org.tollFree && (
                    <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                      Toll-Free
                    </span>
                  )}
                </div>

                {/* SERVICES */}

                <div>
                  <p className="text-sm leading-relaxed text-slate-300">
                    {org.services || 'Support services information unavailable.'}
                  </p>
                </div>

                {/* LOCATION AND HOURS */}

                <div className="grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-3 text-xs text-slate-400 sm:grid-cols-2">

                  <div className="flex items-start gap-2">

                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />

                    <div>
                      <p className="font-semibold text-slate-300">
                        Location
                      </p>

                      <p className="mt-1">
                        {org.locations || 'Location information unavailable.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">

                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />

                    <div>
                      <p className="font-semibold text-slate-300">
                        Operating Hours
                      </p>

                      <p className="mt-1">
                        {org.hours || 'Contact organisation to confirm hours.'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* CONTACT CHANNELS */}

                <div className="flex flex-col gap-3 border-t border-slate-800/80 pt-3 sm:flex-row sm:items-center sm:justify-between">

                  <div className="flex items-start gap-2 text-xs text-slate-400">

                    <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />

                    <div>
                      <p className="font-semibold text-slate-300">
                        Available channels
                      </p>

                      <p className="mt-1">
                        {Array.isArray(org.channels) && org.channels.length > 0
                          ? org.channels.join(' · ')
                          : 'Contact organisation for available channels.'}
                      </p>
                    </div>
                  </div>

                  {/* CALL BUTTON */}

                  <div className="shrink-0">

                    {phoneLink ? (
                      <a
                        href={phoneLink}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 sm:w-auto"
                        aria-label={`Call ${org.name || 'support organisation'} at ${org.phone}`}
                      >
                        <Phone className="h-4 w-4" />
                        Call {org.phone}
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-xs text-slate-400">
                        <Phone className="h-4 w-4" />
                        Phone unavailable
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* PRIVACY AND SAFETY NOTICE */}

      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">

        <div className="flex items-start gap-3">

          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />

          <div>
            <h4 className="text-sm font-semibold text-slate-200">
              Your safety and privacy matter
            </h4>

            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              You decide which organisation to contact. Viewing this
              directory does not automatically notify anyone or share
              your personal information.
            </p>

            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              Contact details and operating hours should be independently
              verified before relying on them. Emergency availability
              may change.
            </p>
          </div>
        </div>
      </div>

    </section>
  );
}
