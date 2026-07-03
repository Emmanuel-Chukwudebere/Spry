/**
 * tests/fixtures/samples.ts
 *
 * Golden sample captures validated against real bank SMS and voice transcripts.
 * Used by R3 (extraction tests with mocked model) and downstream tasks.
 */

export interface SampleCapture {
  label: string
  channel: 'sms' | 'receipt' | 'voice' | 'whatsapp' | 'manual'
  raw: string
}

export const SAMPLE_CAPTURES: SampleCapture[] = [
  {
    label: 'First Bank CPWInward credit (inward credit via Interswitch)',
    channel: 'sms',
    raw: 'Credit: 315XXXX491 Amt: NGN4,200.00 Date: 02-JUL-2026 11:26:21 Desc: CPWInward:100004260702102620164199087292. Bal: NGN4,346.39CR Pay with FirstOnline',
  },
  {
    label: 'First Bank CEVA transfer credit (named sender)',
    channel: 'sms',
    raw: 'Credit: 315XXXX491 Amt: NGN10,000.00 Date: 30-JUN-2026 19:38:36 Desc: CEVA:TRF/ /CHUKWUDEBERE EMMANUEL ONYINYE. Bal: NGN10,277.02CR Pay with FirstOnline',
  },
  {
    label: 'First Bank FIP:MB OPY debit (Opay instant payment out)',
    channel: 'sms',
    raw: 'Debit: 315XXXX491 Amt: NGN10,000.00 Date: 30-JUN-2026 19:40:53 Desc: FIP:MB:OPY/EMMANUEL ONYINYECH/EMMANUEL O. Bal: NGN250.14CR. Dial *894*11# to get loan',
  },
  {
    label: 'Citi-style multi-line NEFT credit',
    channel: 'sms',
    raw: 'Acct:237****192\nDT:06/02/2026 06:57:44 PM\nNEFT/CITI/ECART INTERNET SERVI\nCR Amt:3,011.41\nBal:7,146.71\nDial *966# for quick airtime/Data purchase',
  },
  {
    label: 'First Bank CPY bank charge debit',
    channel: 'sms',
    raw: 'Debit: 315XXXX491 Amt: NGN53.75 Date: 02-JUL-2026 08:34:56 Desc: CPY CHARGES. Bal: NGN146.39CR. Dial *894*11# to get loan',
  },
  {
    label: 'Voice transcript — two transactions (transport + send to mom)',
    channel: 'voice',
    raw: 'I spent 5,000 Naira on transport to a client meeting and sent 10K to my mom.',
  },
  {
    label: 'OPay receipt screenshot (OWealth transfer)',
    channel: 'receipt',
    raw: 'IMAGE: OPay/OWealth receipt — Transfer to CHUKWUDEBERE EMMANUEL ONYINYECHI, NGN4,200.00, Successful, First Bank Of Nigeria 3154061491, Session ID 100004260702102620164199087292, Jul 2nd 2026 11:26:14, Payment Method OWealth',
  },
]
