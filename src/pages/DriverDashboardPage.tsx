import React, { useState } from 'react';
import { Calendar, LogIn, MapPin, QrCode, XCircle, Zap } from 'lucide-react';
import { QRCodeSvg } from '../components/QRCodeSvg';
import { Booking, UserProfile } from '../types';
import { downloadBookingIcs } from '../utils/icsAndArtwork';

interface DriverDashboardPageProps {
  currentUser: UserProfile | null;
  bookings: Booking[];
  onSignIn: () => Promise<void>;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onGoToDiscover: () => void;
}

export const DriverDashboardPage: React.FC<DriverDashboardPageProps> = ({
  currentUser,
  bookings,
  onSignIn,
  onCancelBooking,
  onGoToDiscover,
}) => {
  const [selectedQrBooking, setSelectedQrBooking] = useState<Booking | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-14 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-600/10 text-emerald-600 flex items-center justify-center mx-auto">
          <QrCode className="w-6 h-6" />
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
          Sign In to View Your Bookings & QR Passes
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Your EV charging slot reservations and QR check-in passes are tied securely to your Google account.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>Sign In with Google</span>
        </button>
      </div>
    );
  }

  const activeBookings = bookings.filter((b) => b.status === 'confirmed');
  const pastBookings = bookings.filter((b) => b.status !== 'confirmed');

  const handleCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    try {
      await onCancelBooking(bookingId);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 pb-20 md:pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            My Bookings & QR Passes
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Signed in as {currentUser.displayName} ({currentUser.email})
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToDiscover}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
        >
          <MapPin className="w-4 h-4" />
          <span>Find Chargers</span>
        </button>
      </div>

      {/* Active Reservations */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Active Reservations ({activeBookings.length})
        </h2>

        {activeBookings.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              No active charging slots reserved
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select any station on the Find Chargers map to reserve a time slot and receive a QR pass.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeBookings.map((bk) => (
              <div
                key={bk.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Confirmed · {bk.id}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
                      {bk.stationName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                      {bk.stationAddress}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                      ₹{bk.totalAmount}
                    </div>
                    <div className="text-[11px] text-slate-400">{bk.durationMinutes} mins</div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">CHARGER BAY</div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {bk.chargerName} ({bk.connectorType} · {bk.powerKw}kW)
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">DATE & START</div>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                      {bk.date} · {bk.startTime}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedQrBooking(bk)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Show QR Pass</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadBookingIcs(bk)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                      <span>.ics</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={cancellingId === bk.id}
                    onClick={() => handleCancel(bk.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{cancellingId === bk.id ? 'Cancelling...' : 'Cancel'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Past / Cancelled Reservations */}
      {pastBookings.length > 0 && (
        <section className="space-y-3 pt-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Past & Cancelled ({pastBookings.length})
          </h2>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {pastBookings.map((bk) => (
              <div
                key={bk.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {bk.stationName}
                  </span>{' '}
                  · <span className="text-slate-500">{bk.chargerName}</span>
                  <div className="text-slate-400 font-mono tabular-nums mt-0.5">
                    {bk.date} at {bk.startTime} ({bk.durationMinutes}m) · ID: {bk.id}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[11px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-500 self-start sm:self-center">
                  {bk.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* QR Pass Modal */}
      {selectedQrBooking && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
              CHECK-IN QR PASS · {selectedQrBooking.id}
            </div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {selectedQrBooking.stationName}
            </h3>
            <div className="p-4 bg-white rounded-xl border border-slate-200 inline-block mx-auto">
              <QRCodeSvg value={selectedQrBooking.qrPayload} size={160} />
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums space-y-1">
              <div className="font-bold flex items-center justify-center gap-1">
                <Zap className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {selectedQrBooking.chargerName} ({selectedQrBooking.connectorType})
                </span>
              </div>
              <div>
                {selectedQrBooking.date} · {selectedQrBooking.startTime} (
                {selectedQrBooking.durationMinutes} mins)
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedQrBooking(null)}
              className="w-full py-2.5 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-slate-800 text-white cursor-pointer"
            >
              Close Pass
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
