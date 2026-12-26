export interface ParsedSMS {
    amount: number;
    merchant?: string;
}

export const parseBankSMS = (sms: string): ParsedSMS | null => {
    if (!sms || typeof sms !== 'string') return null;

    // Match amounts like Rs. 500, INR 1,250.50, ₹500
    const amountRegex = /(?:Rs\.?|INR|₹)\s*(\d[\d,]*(?:\.\d{1,2})?)/i;
    const match = sms.match(amountRegex);

    if (match && match[1]) {
        const amount = parseFloat(match[1].replace(/,/g, ''));
        if (!Number.isFinite(amount) || amount <= 0) return null;

        // Merchant extraction (e.g. "at Starbucks", "to John")
        let merchant = undefined;
        const merchantRegex = /\b(?:at|to)\s+([A-Za-z0-9][A-Za-z0-9\s&'_-]+?)(?=\s+(?:on|via|ref|using|from|for)\b|[.,;]|$)/i;
        const merchantMatch = sms.match(merchantRegex);
        if (merchantMatch && merchantMatch[1]) {
            merchant = merchantMatch[1].trim();
        }

        return { amount, merchant };
    }

    return null;
};
