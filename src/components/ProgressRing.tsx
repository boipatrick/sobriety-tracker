import React from 'react';

interface ProgressRingProps {
  totalDays: number;
  progress: number; // 0 to 1
  unitSingular?: string;
  unitPlural?: string;
  isFutureStart?: boolean;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  totalDays,
  progress,
  unitSingular = 'day of abstinence',
  unitPlural = 'days of abstinence',
  isFutureStart = false,
}) => {
  const size = 272;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  const visualProgress = clamped > 0 && clamped < 0.02 ? 0.02 : clamped;
  const dashOffset = circumference * (1 - visualProgress);
  const unitLabel = totalDays === 1 ? unitSingular : unitPlural;

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${totalDays} ${unitLabel}, ${Math.round(
        clamped * 100
      )} percent toward next milestone`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 transform"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-neutral-200 dark:stroke-neutral-900"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#FF6B1A"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="text-[4.75rem] font-bold leading-none tracking-tight text-black tabular-nums dark:text-white sm:text-[5.25rem]">
          {totalDays}
        </span>
        <span className="mt-2.5 text-sm font-medium tracking-wide text-neutral-600 dark:text-neutral-400">
          {isFutureStart ? 'starts soon' : unitLabel}
        </span>
      </div>
    </div>
  );
};
