const integerFormat = new Intl.NumberFormat(undefined, { useGrouping: true });

export function exactDecimal(value: string): string {
    const negative = value.startsWith('-');
    const [whole, fraction] = (negative ? value.slice(1) : value).split('.');
    return `${negative ? '−' : ''}${integerFormat.format(BigInt(whole))}${fraction === undefined ? '' : `.${fraction}`}`;
}

export function money(value: string | null, currency: string): string {
    return value === null
        ? 'Unavailable'
        : `${currency} ${exactDecimal(value)}`;
}
