const integerFormat = new Intl.NumberFormat(undefined, { useGrouping: true });
const decimalPattern = /^-?\d+(?:\.\d+)?$/;

export function isDecimalString(value: string): boolean {
    return decimalPattern.test(value.trim());
}

export function exactDecimal(value: string): string {
    const normalized = value.trim();

    if (!decimalPattern.test(normalized)) {
        // Evidence and diagnostic values can be textual (for example a
        // forecast freshness status). Never pass those to BigInt.
        return value;
    }

    const negative = normalized.startsWith('-');
    const [whole, fraction] = (
        negative ? normalized.slice(1) : normalized
    ).split('.');
    return `${negative ? '−' : ''}${integerFormat.format(BigInt(whole))}${fraction === undefined ? '' : `.${fraction}`}`;
}

export function evidenceDisplay(value: unknown, unit?: unknown): string {
    const text = scalarText(value);
    if (!text) return 'Unavailable';

    const display = exactDecimal(text);
    const suffix = typeof unit === 'string' ? unit.trim() : '';

    return suffix ? `${display} ${suffix}` : display;
}

function scalarText(value: unknown): string {
    if (typeof value === 'string') return value.trim();
    return typeof value === 'number' && Number.isFinite(value)
        ? String(value)
        : '';
}

export function money(value: unknown, currency: string): string {
    const text = scalarText(value);

    return isDecimalString(text)
        ? `${currency} ${exactDecimal(text)}`
        : 'Unavailable';
}

export function percentage(
    value: unknown,
    unavailable = 'Unavailable',
): string {
    const text = scalarText(value);
    return isDecimalString(text) ? `${exactDecimal(text)}%` : unavailable;
}
