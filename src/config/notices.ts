// Notice types and prices. Imported by BOTH the browser and the edge functions,
// so the price a reader sees is the price the server charges. The server always
// recomputes the amount from this file and ignores any price sent by the browser.

export const NOTICE_TYPES = ['funeral', 'obituary', 'memorial', 'thanksgiving', 'public_notice'] as const;
export type NoticeType = (typeof NOTICE_TYPES)[number];

export const NOTICE_TYPE_LABELS: Record<NoticeType, string> = {
  funeral: 'Funeral announcement',
  obituary: 'Obituary',
  memorial: 'Memorial / anniversary',
  thanksgiving: 'Thanksgiving service',
  public_notice: 'Public notice',
};

// TODO(owner): PLACEHOLDER PRICES. Set the real price in Ghana cedis for each
// notice type before launch. A price of 0 skips payment and the notice goes
// straight to the moderation queue (marked "waived").
export const NOTICE_PRICES_GHS: Record<NoticeType, number> = {
  funeral: 100,
  obituary: 100,
  memorial: 80,
  thanksgiving: 60,
  public_notice: 120,
};

export const NOTICE_CURRENCY = 'GHS';

export function noticeAmountPesewas(type: NoticeType): number {
  return Math.round(NOTICE_PRICES_GHS[type] * 100);
}
