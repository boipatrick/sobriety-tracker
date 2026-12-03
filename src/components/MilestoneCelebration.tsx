import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { getMilestoneMessage } from '../utils/sobriety';

interface MilestoneCelebrationProps {
  trackerName: string;
  milestoneDays: number;
  onContinue: () => void;
}

export const MilestoneCelebration: React.FC<MilestoneCelebrationProps> = ({
  trackerName,
  milestoneDays,
  onContinue,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        onContinue();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onContinue]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="milestone-celebration-number"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-white px-6 py-12 text-center text-black dark:bg-black dark:text-white sm:py-16"
    >
      <p className="text-xs font-medium text-[#FF6B1A]">
        {trackerName} · Milestone
      </p>

      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-md space-y-5"
      >
        <p
          id="milestone-celebration-number"
          className="text-[6.5rem] font-bold leading-none tracking-tight text-black tabular-nums dark:text-white sm:text-[8rem]"
        >
          {milestoneDays}
        </p>
        <p className="text-base leading-relaxed text-neutral-600 text-balance dark:text-neutral-300 sm:text-lg">
          {getMilestoneMessage(milestoneDays)}
        </p>
      </motion.div>

      <div className="w-full max-w-xs">
        <button
          type="button"
          autoFocus
          onClick={onContinue}
          className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-[#FF6B1A] px-6 py-3.5 text-sm font-semibold text-black transition-transform duration-150 hover:opacity-95 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF6B1A]"
        >
          Continue
        </button>
      </div>
    </motion.div>
  );
};
