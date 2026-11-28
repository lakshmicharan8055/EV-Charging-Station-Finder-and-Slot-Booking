import { Booking } from '../types';
import { minutesToTime, timeToMinutes } from './calculations';

/**
 * Generates an RFC 5545 .ics calendar file string and triggers a browser download.
 */
export function downloadBookingIcs(booking: Booking): void {
  const dateCompact = booking.date.replace(/-/g, '');
  const startMins = timeToMinutes(booking.startTime);
  const endMins = startMins + booking.durationMinutes;
  const startCompact = booking.startTime.replace(':', '') + '00';
  const endCompact = minutesToTime(endMins).replace(':', '') + '00';

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ChargeSpot EV Network//Hyderabad//EN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@chargespot.in`,
    `DTSTAMP:${dateCompact}T${startCompact}`,
    `DTSTART:${dateCompact}T${startCompact}`,
    `DTEND:${dateCompact}T${endCompact}`,
    `SUMMARY:EV Charging Slot — ${booking.stationName} (${booking.chargerName})`,
    `DESCRIPTION:Booking ID: ${booking.id}\\nCharger: ${booking.chargerName} (${booking.connectorType} - ${booking.powerKw}kW)\\nTotal Amount: INR ${booking.totalAmount}`,
    `LOCATION:${booking.stationAddress}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ChargeSpot-${booking.id}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates a deterministic SVG data URI illustration for stations so every station
 * card and gallery has crisp, domain-authentic visuals with zero external broken links.
 */
export function createStationSvgDataUri(params: {
  title: string;
  area: string;
  themeIndex: number;
  powerKw: number;
}): string {
  const palettes = [
    { bg1: '#064e3b', bg2: '#0f172a', accent: '#10b981', glow: '#34d399' },
    { bg1: '#0f172a', bg2: '#1e293b', accent: '#14b8a6', glow: '#2dd4bf' },
    { bg1: '#111827', bg2: '#065f46', accent: '#34d399', glow: '#6ee7b7' },
    { bg1: '#042f2e', bg2: '#0f172a', accent: '#0d9488', glow: '#5eead4' },
    { bg1: '#1e1b4b', bg2: '#064e3b', accent: '#10b981', glow: '#a7f3d0' },
  ];
  const pal = palettes[params.themeIndex % palettes.length];
  const safeArea = params.area.replace(/[&<>'"]/g, '');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${pal.bg1}"/>
        <stop offset="100%" stop-color="${pal.bg2}"/>
      </linearGradient>
      <linearGradient id="canopy" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${pal.accent}" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#0f172a" stop-opacity="0.9"/>
      </linearGradient>
    </defs>
    <rect width="800" height="500" fill="url(#g)"/>
    <!-- Architectural grid lines -->
    <g stroke="${pal.accent}" stroke-opacity="0.14" stroke-width="1">
      <line x1="0" y1="360" x2="800" y2="360"/>
      <line x1="0" y1="410" x2="800" y2="410"/>
      <line x1="0" y1="460" x2="800" y2="460"/>
      <line x1="150" y1="360" x2="60" y2="500"/>
      <line x1="300" y1="360" x2="250" y2="500"/>
      <line x1="500" y1="360" x2="550" y2="500"/>
      <line x1="650" y1="360" x2="740" y2="500"/>
    </g>
    <!-- Solar Canopy Structure -->
    <polygon points="90,130 710,130 760,185 40,185" fill="url(#canopy)" stroke="${pal.accent}" stroke-width="2"/>
    <rect x="145" y="185" width="16" height="175" fill="#334155"/>
    <rect x="639" y="185" width="16" height="175" fill="#334155"/>
    <!-- LED Canopy Strip -->
    <line x1="60" y1="185" x2="740" y2="185" stroke="${pal.glow}" stroke-width="4"/>
    <!-- Charging Dispensers -->
    <g transform="translate(220, 215)">
      <rect x="0" y="0" width="74" height="145" rx="8" fill="#1e293b" stroke="${pal.accent}" stroke-width="2"/>
      <rect x="14" y="20" width="46" height="32" rx="4" fill="#0f172a" stroke="${pal.glow}" stroke-width="1.5"/>
      <circle cx="37" cy="82" r="10" fill="${pal.accent}" fill-opacity="0.25" stroke="${pal.glow}" stroke-width="2"/>
      <path d="M74,60 C95,60 95,125 74,130" fill="none" stroke="${pal.glow}" stroke-width="3"/>
    </g>
    <g transform="translate(363, 215)">
      <rect x="0" y="0" width="74" height="145" rx="8" fill="#1e293b" stroke="${pal.accent}" stroke-width="2"/>
      <rect x="14" y="20" width="46" height="32" rx="4" fill="#0f172a" stroke="${pal.glow}" stroke-width="1.5"/>
      <circle cx="37" cy="82" r="10" fill="${pal.accent}" fill-opacity="0.25" stroke="${pal.glow}" stroke-width="2"/>
      <path d="M74,60 C95,60 95,125 74,130" fill="none" stroke="${pal.glow}" stroke-width="3"/>
    </g>
    <g transform="translate(506, 215)">
      <rect x="0" y="0" width="74" height="145" rx="8" fill="#1e293b" stroke="${pal.accent}" stroke-width="2"/>
      <rect x="14" y="20" width="46" height="32" rx="4" fill="#0f172a" stroke="${pal.glow}" stroke-width="1.5"/>
      <circle cx="37" cy="82" r="10" fill="${pal.accent}" fill-opacity="0.25" stroke="${pal.glow}" stroke-width="2"/>
      <path d="M74,60 C95,60 95,125 74,130" fill="none" stroke="${pal.glow}" stroke-width="3"/>
    </g>
    <!-- Green EV Bay Markings -->
    <polygon points="185,375 315,375 300,445 155,445" fill="${pal.accent}" fill-opacity="0.18" stroke="${pal.accent}" stroke-width="1.5"/>
    <polygon points="335,375 465,375 465,445 335,445" fill="${pal.accent}" fill-opacity="0.18" stroke="${pal.accent}" stroke-width="1.5"/>
    <polygon points="485,375 615,375 645,445 500,445" fill="${pal.accent}" fill-opacity="0.18" stroke="${pal.accent}" stroke-width="1.5"/>
    <!-- Station Architectural Header Label -->
    <text x="400" y="164" text-anchor="middle" fill="#f8fafc" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="18" letter-spacing="1.5">CHARGESPOT · ${safeArea.toUpperCase()} · ${params.powerKw}KW</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
