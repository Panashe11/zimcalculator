
'use client';

import React, { useEffect, useState } from 'react';

import {
  Bot,
  FolderLock,
  BookOpen,
  Siren,
  ShieldCheck,
  LogOut,
  Sparkles,
  Clock,
  Lock,
  AlertTriangle,
} from 'lucide-react';

import SafeSpaceAI from './SafeSpaceAI';
import EvidenceVault from './EvidenceVault';
import ResourceFinder from './ResourceFinder';
import EmergencyWorkflow from './EmergencyWorkflow';

// ==========================================
// TYPES
// ==========================================

type DashboardTab =
  | 'ai'
  | 'vault'
  | 'directory'
  | 'sos'
  | 'privacy';

interface DashboardProps {
  onQuickExit: () => void;

  // Central encryption key derived from
  // the calculator PIN in the parent component.
  cryptoKey: CryptoKey;
}

// ==========================================
// CONFIGURATION
// ==========================================

const INACTIVITY_TIMEOUT = 3 * 60 * 1000;

// ==========================================
// DASHBOARD COMPONENT
// ==========================================

export default function SafeSpaceDashboard({
  onQuickExit,
  cryptoKey,
}: DashboardProps) {
  const [activeTab, setActiveTab] =
    useState<DashboardTab>('ai');

  // ==========================================
  // AUTO-LOCK AFTER INACTIVITY
  // ==========================================

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(timer);

      timer = setTimeout(() => {
        onQuickExit();
      }, INACTIVITY_TIMEOUT);
    };

    const activityEvents = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ] as const;

    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, resetTimer, {
        passive: true,
      });
    });

    resetTimer();

    return () => {
      clearTimeout(timer);

      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, resetTimer);
      });
    };
  }, [onQuickExit]);

  // ==========================================
  // NAVIGATION TABS
  // ==========================================

  const tabs = [
    {
      id: 'ai',
      label: 'SafeSpace AI',
      icon: Bot,
    },
    {
      id: 'vault',
      label: 'Vault',
      icon: FolderLock,
    },
    {
      id: 'directory',
      label: 'Directory',
      icon: BookOpen,
    },
    {
      id: 'sos',
      label: 'Emergency',
      icon: Siren,
    },
    {
      id: 'privacy',
      label: 'Privacy',
      icon: ShieldCheck,
    },
  ] as const;

  // ==========================================
  // TAB NAVIGATION
  // ==========================================

  function changeTab(tab: DashboardTab) {
    setActiveTab(tab);
  }

  // ==========================================
  // QUICK EXIT
  // ==========================================

  function handleQuickExit() {
    onQuickExit();
  }

  // ==========================================
  // RENDER ACTIVE MODULE
  // ==========================================

  function renderActiveModule() {
    switch (activeTab) {
      case 'ai':
        return <SafeSpaceAI />;

      case 'vault':
        return <EvidenceVault cryptoKey={cryptoKey} />;

      case 'directory':
        return <ResourceFinder />;

      case 'sos':
        return <EmergencyWorkflow />;

      case 'privacy':
        return <PrivacyCentre />;

      default:
        return <SafeSpaceAI />;
    }
  }

  // ==========================================
  // MAIN DASHBOARD UI
  // ==========================================

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 pb-14 text-slate-100">

      {/* TOP NAVIGATION BAR */}

      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-900/95 px-4 py-3 backdrop-blur-md">

        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">

          {/* BRAND */}

          <div className="min-w-0">

            <div className="flex items-center gap-2">

              <h1 className="truncate text-base font-bold tracking-tight text-white">
                zimCalculator
                <span className="text-sky-400">
                  {' '}· SafeSpace
                </span>
              </h1>

              <span className="hidden items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/15 px-2 py-0.5 text-[10px] text-sky-300 sm:inline-flex">
                <Sparkles className="h-3 w-3" />
                Discreet Mode
              </span>

            </div>

            <p className="mt-0.5 text-[11px] text-slate-400">
              Protect · Guide · Connect
            </p>

          </div>

          {/* QUICK EXIT */}

          <button
            type="button"
            onClick={handleQuickExit}
            className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-md shadow-rose-950/50 transition hover:bg-rose-500 active:scale-95"
            aria-label="Quick exit SafeSpace"
          >
            <LogOut className="h-3.5 w-3.5" />
            Quick Exit
          </button>

        </div>
      </header>

      {/* MAIN CONTENT */}

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">

        {/* NAVIGATION */}

        <nav
          aria-label="SafeSpace navigation"
          className="grid grid-cols-5 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/95 p-1.5 shadow-lg"
        >

          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => changeTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={tab.label}
                className={`flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-[10px] font-medium transition sm:text-[11px] ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />

                <span className="max-w-full truncate">
                  {tab.label}
                </span>
              </button>
            );
          })}

        </nav>

        {/* ACTIVE MODULE */}

        <section aria-label={`${activeTab} section`}>
          {renderActiveModule()}
        </section>

      </main>
    </div>
  );
}

// ==========================================
// PRIVACY CENTRE
// ==========================================

function PrivacyCentre() {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 text-xs text-slate-300">

      {/* HEADER */}

      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-4">

        <div>
          <h2 className="text-base font-bold text-white">
            Privacy & Security Centre
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            Understand how SafeSpace handles your information.
          </p>
        </div>

        <ShieldCheck className="h-7 w-7 shrink-0 text-emerald-400" />

      </div>

      {/* AUTO LOCK */}

      <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">

        <div className="mb-2 flex items-center gap-2">
          <Clock className="h-4 w-4 text-sky-400" />

          <h3 className="font-semibold text-white">
            Automatic inactivity lock
          </h3>
        </div>

        <p className="leading-relaxed text-slate-400">
          SafeSpace triggers the Quick Exit action after three minutes
          without detected user activity. You can also use Quick Exit
          manually whenever you need to leave.
        </p>

        <p className="mt-2 text-emerald-300">
          Configured inactivity period: 3 minutes.
        </p>

      </div>

      {/* CENTRAL ENCRYPTION */}

      <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">

        <div className="mb-2 flex items-center gap-2">
          <Lock className="h-4 w-4 text-emerald-400" />

          <h3 className="font-semibold text-white">
            Central encryption system
          </h3>
        </div>

        <p className="leading-relaxed text-slate-400">
          SafeSpace uses the encryption key derived from your central
          calculator PIN to unlock protected modules. The Evidence
          Vault is being integrated with this central key so that
          you do not need a separate vault passphrase.
        </p>

        <p className="mt-2 text-slate-500">
          Encryption is performed on the device using Web Crypto
          and AES-GCM. The central key is held in application memory
          while SafeSpace is unlocked.
        </p>

      </div>

      {/* PASSPHRASE AND RECOVERY */}

      <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">

        <div className="mb-2 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />

          <h3 className="font-semibold text-white">
            PIN and recovery
          </h3>
        </div>

        <p className="leading-relaxed text-slate-400">
          Your central PIN is used to derive the encryption key.
          If you lose the PIN and have no recovery mechanism,
          encrypted information may become permanently inaccessible.
        </p>

      </div>

      {/* QUICK EXIT */}

      <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">

        <div className="mb-2 flex items-center gap-2">
          <LogOut className="h-4 w-4 text-sky-400" />

          <h3 className="font-semibold text-white">
            Quick Exit
          </h3>
        </div>

        <p className="leading-relaxed text-slate-400">
          Quick Exit invokes the parent application's exit handler,
          which clears the active encryption key from the dashboard
          state and returns the application to its calculator screen.
        </p>

      </div>

      {/* DEVICE SECURITY LIMITATIONS */}

      <div className="rounded-xl border border-amber-900/60 bg-amber-950/20 p-4">

        <div className="mb-2 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400" />

          <h3 className="font-semibold text-amber-300">
            Important device safety information
          </h3>
        </div>

        <p className="leading-relaxed text-amber-100/70">
          Quick Exit and automatic locking do not erase browser
          history, network records, downloaded files or device
          monitoring software. They cannot guarantee that another
          person with access to your device will not discover
          your activity.
        </p>

      </div>

      {/* AI PRIVACY */}

      <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-4">

        <div className="mb-2 flex items-center gap-2">
          <Bot className="h-4 w-4 text-sky-400" />

          <h3 className="font-semibold text-white">
            AI Support Navigator
          </h3>
        </div>

        <p className="leading-relaxed text-slate-400">
          Messages sent to the AI Support Navigator are processed
          by the configured backend service. Do not share passwords,
          sensitive identifying details or evidence files unless
          you have deliberately chosen to share information and
          understand how the service processes it.
        </p>

      </div>

      {/* USER CONTROL */}

      <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-4">

        <div className="mb-2 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />

          <h3 className="font-semibold text-emerald-300">
            Your choices matter
          </h3>
        </div>

        <p className="leading-relaxed text-emerald-100/70">
          You decide whether to use the AI assistant, store evidence,
          contact an organisation or prepare an emergency message.
          SafeSpace should never automatically report your situation
          or share your evidence without your explicit consent.
        </p>

      </div>

      {/* FOOTER */}

      <p className="pt-2 text-center text-[10px] leading-relaxed text-slate-500">
        zimCalculator – SafeSpace · Privacy-first. AI-powered.
        Survivor-centred.
      </p>

    </section>
  );
}
