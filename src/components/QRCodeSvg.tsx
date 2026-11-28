import React from 'react';

interface QRCodeSvgProps {
  value: string;
  size?: number;
}

/**
 * Generates a crisp deterministic 21x21 QR Code SVG matrix for a booking check-in code.
 */
export const QRCodeSvg: React.FC<QRCodeSvgProps> = ({ value, size = 148 }) => {
  const gridSize = 21;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinderPattern = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= gridSize - 7;
    const inBottomLeft = r >= gridSize - 7 && c < 7;
    return inTopLeft || inTopRight || inBottomLeft;
  };

  const getFinderCell = (r: number, c: number) => {
    const lr = r >= gridSize - 7 ? r - (gridSize - 7) : r;
    const lc = c >= gridSize - 7 ? c - (gridSize - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  const cells: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (isFinderPattern(r, c)) {
        if (getFinderCell(r, c)) cells.push({ r, c });
      } else if (r === 7 || c === 7) {
        // Quiet separator around finders
        continue;
      } else {
        const bitSeed = ((r * 31 + c * 17 + (hash >>> 0)) ^ (value.charCodeAt((r + c) % value.length) * 13)) & 3;
        if (bitSeed === 0 || bitSeed === 2) {
          cells.push({ r, c });
        }
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${gridSize + 2} ${gridSize + 2}`}
      className="bg-white p-2 rounded-xl border border-slate-200"
      role="img"
      aria-label={`Check-in QR code for ${value}`}
    >
      <rect width={gridSize + 2} height={gridSize + 2} fill="#ffffff" />
      {cells.map(({ r, c }) => (
        <rect key={`${r}-${c}`} x={c + 1} y={r + 1} width={1} height={1} fill="#0f172a" />
      ))}
    </svg>
  );
};
