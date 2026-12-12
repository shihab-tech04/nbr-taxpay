import type { RefObject } from 'react';
import { Check } from 'lucide-react';

interface PaymentServiceProgressBarProps {
  stage: number;
  stages: string[];
  shortStages: string[];
  stepHeadingRef: RefObject<HTMLParagraphElement | null>;
  stepAnnouncement: string;
  stepFractionText: string;
  progressLabel: string;
}

export function PaymentServiceProgressBar({
  stage,
  stages,
  shortStages,
  stepHeadingRef,
  stepAnnouncement,
  stepFractionText,
  progressLabel,
}: PaymentServiceProgressBarProps) {
  return (
    <>
      <p ref={stepHeadingRef} tabIndex={-1} className="sr-only" aria-label={stepAnnouncement}>
        {stepFractionText}
      </p>
      <ol className="tax-service-choice__progress sr-only" aria-label={progressLabel}>
        {stages.map((name, index) => (
          <li
            key={name}
            className={
              index + 1 === stage
                ? 'tax-service-choice__stage--current'
                : index + 1 < stage
                  ? 'tax-service-choice__stage--complete'
                  : 'tax-service-choice__stage--upcoming'
            }
            aria-label={`${index + 1}. ${name}`}
            data-progress-status={index + 1 < stage ? 'complete' : index + 1 === stage ? 'current' : 'upcoming'}
            aria-current={index + 1 === stage ? 'step' : undefined}
          >
            <span className="tax-service-choice__stage-number">
              {index + 1 < stage ? <Check size={16} aria-hidden="true" /> : index + 1}
            </span>
            <span className="tax-service-choice__stage-label tax-service-choice__stage-label--full" aria-hidden="true">
              {name}
            </span>
            <span className="tax-service-choice__stage-label tax-service-choice__stage-label--short" aria-hidden="true">
              {shortStages[index]}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
