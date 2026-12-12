import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language } from '../../../types/tax';
import type { OtherTaxAllocation, OtherTaxTaxpayer } from './otherTaxCatalogueHelpers';

interface OtherTaxTaxpayerTabsProps {
  language: Language;
  taxpayers: OtherTaxTaxpayer[];
  lines: OtherTaxAllocation[];
  activeId?: string;
  invalidLines: OtherTaxAllocation[];
  firstInvalid?: OtherTaxAllocation;
  firstMissingTaxpayer?: OtherTaxTaxpayer;
  maskTaxpayerTin: boolean;
  onSelectTaxpayer: (taxpayerId: string) => void;
}

export function OtherTaxTaxpayerTabs({
  language,
  taxpayers,
  lines,
  activeId,
  invalidLines,
  firstInvalid,
  firstMissingTaxpayer,
  maskTaxpayerTin,
  onSelectTaxpayer,
}: OtherTaxTaxpayerTabsProps) {
  const bn = language === 'bn';
  const tx = (en: string, bangla: string) => (bn ? bangla : en);
  const taxpayerTabsRef = useRef<HTMLDivElement>(null);
  const [railEdges, setRailEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const rail = taxpayerTabsRef.current;
    if (!rail) return;
    const update = () =>
      setRailEdges(previous => {
        const next = {
          left: rail.scrollLeft > 2,
          right: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
        };
        return previous.left === next.left && previous.right === next.right ? previous : next;
      });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    if (rail.firstElementChild) observer.observe(rail.firstElementChild);
    return () => observer.disconnect();
  }, [taxpayers.length]);

  const scrollTaxpayers = (direction: -1 | 1) => {
    const rail = taxpayerTabsRef.current;
    if (rail) rail.scrollBy({ left: direction * Math.max(160, rail.clientWidth * 0.7), behavior: 'smooth' });
  };

  return (
    <div className="other-tax-taxpayer-section">
      <div className="other-tax-taxpayer-nav">
        <div
          ref={taxpayerTabsRef}
          role="group"
          aria-label={tx('Choose a taxpayer to assign payment heads', 'করদাতা নির্বাচন করুন')}
          className="other-tax-taxpayer-tabs"
          data-testid="other-tax-taxpayer-tabs"
          onScroll={() => {
            const rail = taxpayerTabsRef.current;
            if (rail) {
              setRailEdges({
                left: rail.scrollLeft > 2,
                right: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
              });
            }
          }}
        >
          {taxpayers.map((person, index) => {
            const selectedCount = lines.filter(line => line.taxpayerId === person.id).length;
            const active = activeId === person.id;
            const issues = invalidLines.filter(line => line.taxpayerId === person.id).length;
            const noHead = firstMissingTaxpayer?.id === person.id && !firstInvalid;
            const name = person.name.trim() || tx('Taxpayer', 'করদাতা') + ' ' + (index + 1);
            const visibleTin = maskTaxpayerTin ? person.tin.slice(0, 3) + '****' : person.tin;
            return (
              <button
                key={person.id}
                type="button"
                aria-pressed={active}
                data-taxpayer-id={person.id}
                data-invalid={issues > 0 || noHead ? 'true' : undefined}
                aria-label={
                  name +
                  ', ' +
                  tx('TIN', 'টিআইএন') +
                  ' ' +
                  visibleTin +
                  ', ' +
                  selectedCount +
                  ' ' +
                  tx('selected', 'নির্বাচিত') +
                  (issues || noHead ? ', ' + tx('incomplete', 'অসম্পূর্ণ') : '')
                }
                title={name + ' · ' + visibleTin}
                onClick={() => onSelectTaxpayer(person.id)}
                className="other-tax-taxpayer-chip"
              >
                <span>{name}</span>
                {selectedCount > 0 && (
                  <span className="other-tax-taxpayer-chip__count" aria-hidden="true">
                    {selectedCount}
                  </span>
                )}
                {(issues > 0 || noHead) && (
                  <span className="other-tax-taxpayer-chip__alert" aria-hidden="true">
                    !
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {railEdges.left && (
          <button
            type="button"
            className="other-tax-taxpayer-nav__arrow other-tax-taxpayer-nav__arrow--left"
            aria-label={tx('Previous taxpayers', 'আগের করদাতারা')}
            onClick={() => scrollTaxpayers(-1)}
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
        )}
        {railEdges.right && (
          <button
            type="button"
            className="other-tax-taxpayer-nav__arrow other-tax-taxpayer-nav__arrow--right"
            aria-label={tx('Next taxpayers', 'পরের করদাতারা')}
            onClick={() => scrollTaxpayers(1)}
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
