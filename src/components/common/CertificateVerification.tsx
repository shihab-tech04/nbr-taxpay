import qrcode from '../../vendor/qrcode-generator/qrcode.mjs';
import type { Language } from '../../types/tax';
import { validCertificateTransactionId } from '../../services/transactionId';

/** The QR contains a locator only, never TIN, a session token, or a grant of access. */
export function CertificateVerification({transactionId,language}:{transactionId:string;language:Language}){
  if(!validCertificateTransactionId(transactionId))return null;
  const url=new URL(import.meta.env.BASE_URL,window.location.origin);
  url.searchParams.set('action','payment_details');
  url.searchParams.set('transactionId',transactionId);
  const href=url.toString();
  const qr=qrcode(0,'M');
  qr.addData(href,'Byte');qr.make();
  const bn=language==='bn';
  const label=bn?'পেমেন্ট রেকর্ড খুলুন':'Open payment record';
  return (
    <div className="payment-certificate-document__verification" data-testid="certificate-verification">
      <div className="payment-certificate-document__qr-frame">
        <img className="payment-certificate-document__qr" width={88} height={88} src={qr.createDataURL(4,12)} alt={label}/>
      </div>
      <div className="payment-certificate-document__verification-copy">
        <p className="payment-certificate-document__verification-primary">
          {bn
            ? 'সংযুক্ত পেমেন্ট রেকর্ড দেখতে কিউআর কোড স্ক্যান করুন।'
            : 'Scan the QR code to access the linked payment record.'}
        </p>
        <a href={href} className="payment-certificate-document__verification-link no-print" data-testid="certificate-verification-link">
          {label}
        </a>
        <p className="payment-certificate-document__verification-note">
          {bn ? 'অনুমোদিত অ্যাকাউন্ট অথবা মূল পেমেন্ট সেশন প্রয়োজন।' : 'Access requires the authorized account or original payment session.'}
        </p>
      </div>
    </div>
  );
}
