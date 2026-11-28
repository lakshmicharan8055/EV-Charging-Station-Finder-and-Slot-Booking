import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, LogIn, Share2, Upload, X, Zap } from 'lucide-react';
import { QRCodeSvg } from '../components/QRCodeSvg';
import { Booking, OccupiedSlot, Station, UserProfile } from '../types';
import {
  calculateSlotPriceInr,
  generateTimeSlots,
  isSlotOccupied,
  minutesToTime,
  timeToMinutes,
} from '../utils/calculations';
import { downloadBookingIcs } from '../utils/icsAndArtwork';

interface BookingFlowModalProps {
  isOpen: boolean;
  onClose: () => void;
  station: Station | null;
  currentUser: UserProfile | null;
  occupiedSlots: OccupiedSlot[];
  onSignInRequired: () => Promise<void>;
  onAdminImportStation: (station: Station) => Promise<Station>;
  onConfirmBooking: (params: {
    station: Station;
    chargerId: string;
    chargerName: string;
    connectorType: Station['chargers'][0]['connectorType'];
    powerKw: number;
    pricePerKwh: number;
    date: string;
    startTime: string;
    durationMinutes: 30 | 60 | 90 | 120;
    totalAmount: number;
  }) => Promise<{ booking?: Booking; error?: string }>;
  onGoToMyBookings: () => void;
  onNotify: (msg: string) => void;
}

const DURATIONS: Array<30 | 60 | 90 | 120> = [30, 60, 90, 120];
const TIME_SLOTS = generateTimeSlots();

function getDateStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const BookingFlowModal: React.FC<BookingFlowModalProps> = ({
  isOpen,
  onClose,
  station,
  currentUser,
  occupiedSlots,
  onSignInRequired,
  onAdminImportStation,
  onConfirmBooking,
  onGoToMyBookings,
  onNotify,
}) => {
  const [step, setStep] = useState<'slot' | 'confirmation'>('slot');
  const [selectedChargerId, setSelectedChargerId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(() => getDateStr(0));
  const [durationMinutes, setDurationMinutes] = useState<30 | 60 | 90 | 120>(60);
  const [selectedStartTime, setSelectedStartTime] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  useEffect(() => {
    if (!station || !isOpen) return;
    setStep('slot');
    setConfirmedBooking(null);
    setErrorMessage('');
    setSelectedStartTime('');
    setSelectedChargerId(station.chargers[0]?.id || '');
  }, [station?.id, isOpen]);

  if (!isOpen || !station) return null;

  const selectedCharger =
    station.chargers.find((c) => c.id === selectedChargerId) || station.chargers[0];

  const priceSummary = calculateSlotPriceInr({
    powerKw: selectedCharger?.powerKw || 60,
    pricePerKwh: selectedCharger?.pricePerKwh || 14,
    durationMinutes,
  });

  const dateOptions = [
    { label: `Today (${getDateStr(0)})`, value: getDateStr(0) },
    { label: `Tomorrow (${getDateStr(1)})`, value: getDateStr(1) },
    { label: `In 2 Days (${getDateStr(2)})`, value: getDateStr(2) },
  ];

  const handleConfirmClick = async () => {
    if (!currentUser) {
      await onSignInRequired();
      return;
    }

    if (!selectedCharger || !selectedStartTime) {
      setErrorMessage('Please select an available start time from the grid.');
      return;
    }

    setErrorMessage('');
    setSubmitting(true);

    try {
      let targetStation = station;
      // If an admin is booking a live Google Maps station that hasn't been saved to Firestore yet, auto-import it
      if (station.source !== 'firestore' && currentUser.role === 'admin') {
        targetStation = await onAdminImportStation(station);
      }

      const res = await onConfirmBooking({
        station: targetStation,
        chargerId: selectedCharger.id,
        chargerName: selectedCharger.name,
        connectorType: selectedCharger.connectorType,
        powerKw: selectedCharger.powerKw,
        pricePerKwh: selectedCharger.pricePerKwh,
        date: selectedDate,
        startTime: selectedStartTime,
        durationMinutes,
        totalAmount: priceSummary.totalAmountInr,
      });

      if (res.error || !res.booking) {
        setErrorMessage(res.error || 'Could not confirm slot reservation.');
        return;
      }

      setConfirmedBooking(res.booking);
      setStep('confirmation');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to reserve slot. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSharePass = async () => {
    if (!confirmedBooking) return;
    const text = `ChargeSpot Pass (${confirmedBooking.id}): ${confirmedBooking.stationName} (${confirmedBooking.chargerName}) on ${confirmedBooking.date} at ${confirmedBooking.startTime}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'ChargeSpot QR Pass', text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        onNotify('Booking pass copied to clipboard.');
      }
    } catch {
      onNotify('Booking pass ready.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {station.area} · {step === 'slot' ? 'Reserve Charging Slot' : 'QR Check-In Pass'}
            </div>
            <h2
              id="booking-modal-title"
              className="text-lg font-extrabold text-slate-900 dark:text-white"
            >
              {station.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 max-h-[82vh] overflow-y-auto">
          {step === 'slot' && (
            <div className="space-y-5">
              {/* Unimported Station Notice */}
              {station.source !== 'firestore' && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-center justify-between gap-3 text-xs">
                  <div className="text-amber-900 dark:text-amber-200">
                    <span className="font-bold">Live Google Maps Station:</span>{' '}
                    {currentUser?.role === 'admin'
                      ? 'Confirming a booking or clicking Import will add this station to the live Firestore catalog.'
                      : 'An administrator needs to import this station into the catalog before slots can be booked.'}
                  </div>
                  {currentUser?.role === 'admin' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={async () => {
                        setSubmitting(true);
                        try {
                          await onAdminImportStation(station);
                          onNotify(`Imported "${station.name}" to catalog.`);
                        } finally {
                          setSubmitting(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import Now</span>
                    </button>
                  )}
                </div>
              )}

              {/* Charger & Date Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="booking-charger-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    1. Select Charger Bay
                  </label>
                  <select
                    id="booking-charger-select"
                    value={selectedCharger?.id || ''}
                    onChange={(e) => {
                      setSelectedChargerId(e.target.value);
                      setSelectedStartTime('');
                    }}
                    className="w-full px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {station.chargers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.connectorType} ({c.powerKw}kW · ₹{c.pricePerKwh}/kWh)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="booking-date-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    2. Select Date
                  </label>
                  <select
                    id="booking-date-select"
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setSelectedStartTime('');
                    }}
                    className="w-full px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {dateOptions.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Duration Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  3. Select Duration
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {DURATIONS.map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => {
                        setDurationMinutes(dur);
                        setSelectedStartTime('');
                      }}
                      className={`py-2 px-3 text-xs font-bold rounded-lg border transition-colors cursor-pointer font-mono tabular-nums ${
                        durationMinutes === dur
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {dur} mins
                    </button>
                  ))}
                </div>
              </div>

              {/* Time-Slot Grid */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    4. Select Start Time ({durationMinutes}-min slot)
                  </span>
                  <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                      Available
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                      Booked
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-56 overflow-y-auto p-1">
                  {TIME_SLOTS.map((slotTime) => {
                    const check = isSlotOccupied({
                      stationId: station.id,
                      chargerId: selectedCharger?.id || '',
                      date: selectedDate,
                      slotTime,
                      durationMinutes,
                      occupiedSlots,
                    });
                    const isSelected = selectedStartTime === slotTime;

                    let btnStyle =
                      'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer';
                    if (isSelected) {
                      btnStyle =
                        'bg-emerald-600 border-emerald-700 text-white font-extrabold ring-2 ring-emerald-400 cursor-pointer';
                    } else if (check.occupied) {
                      btnStyle =
                        'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-400 dark:text-rose-500 line-through cursor-not-allowed opacity-75';
                    }

                    return (
                      <button
                        key={slotTime}
                        type="button"
                        disabled={check.occupied}
                        title={check.reason || `Reserve ${slotTime} (${durationMinutes} mins)`}
                        onClick={() => setSelectedStartTime(slotTime)}
                        className={`py-2 px-2 text-xs font-mono tabular-nums rounded-lg border transition-colors ${btnStyle}`}
                      >
                        <div>{slotTime}</div>
                        <div className="text-[10px] opacity-85">
                          {isSelected ? 'Selected' : check.occupied ? 'Booked' : 'Free'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Concise Summary & Action Footer */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {selectedCharger?.name} · {selectedCharger?.connectorType} (
                      {selectedCharger?.powerKw} kW)
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {selectedStartTime
                      ? `${selectedDate} · ${selectedStartTime} – ${minutesToTime(
                          timeToMinutes(selectedStartTime) + durationMinutes
                        )} (${durationMinutes}m)`
                      : 'Select a start time above'}
                  </div>
                </div>

                <div className="text-left sm:text-right font-mono tabular-nums">
                  <div className="text-xs text-slate-500">
                    Est. ~{priceSummary.estimatedKwh} kWh @ ₹{selectedCharger?.pricePerKwh}/kWh
                  </div>
                  <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    ₹{priceSummary.totalAmountInr}
                  </div>
                </div>
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-lg p-3"
                >
                  {errorMessage}
                </p>
              )}

              {currentUser ? (
                <button
                  type="button"
                  disabled={submitting || !selectedStartTime}
                  onClick={handleConfirmClick}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'Confirming Reservation...'
                    : `Confirm Slot & Generate QR Pass (₹${priceSummary.totalAmountInr})`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignInRequired}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In with Google to Reserve Slot</span>
                </button>
              )}
            </div>
          )}

          {step === 'confirmation' && confirmedBooking && (
            <div className="text-center space-y-6 py-2">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>

              <div>
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  BOOKING CONFIRMED · ID: {confirmedBooking.id}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                  Your Charger Bay is Reserved
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Present this QR pass at {confirmedBooking.stationName} ({confirmedBooking.chargerName}) for check-in.
                </p>
              </div>

              {/* QR Check-In Card */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-5 text-left">
                <div className="p-3 bg-white rounded-xl border border-slate-200 shrink-0">
                  <QRCodeSvg value={confirmedBooking.qrPayload} size={124} />
                </div>
                <div className="space-y-2 text-xs flex-1">
                  <div>
                    <div className="text-slate-400">Station</div>
                    <div className="font-bold text-slate-900 dark:text-white text-sm">
                      {confirmedBooking.stationName}
                    </div>
                    <div className="text-slate-500">{confirmedBooking.stationAddress}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 font-mono tabular-nums">
                    <div>
                      <div className="text-slate-400 text-[10px]">BOOKING ID</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {confirmedBooking.id}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[10px]">CHARGER BAY</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {confirmedBooking.chargerName} ({confirmedBooking.connectorType})
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[10px]">DATE & TIME</div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">
                        {confirmedBooking.date} · {confirmedBooking.startTime} (
                        {confirmedBooking.durationMinutes}m)
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[10px]">SESSION AMOUNT</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        ₹{confirmedBooking.totalAmount}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => downloadBookingIcs(confirmedBooking)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  <span>Add to Calendar (.ics)</span>
                </button>
                <button
                  type="button"
                  onClick={handleSharePass}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-emerald-600" />
                  <span>Share Pass</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToMyBookings();
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  <span>View in My Bookings</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
