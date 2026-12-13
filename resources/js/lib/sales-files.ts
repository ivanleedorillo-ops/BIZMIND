export const salesFileAccept = '.csv,.tsv,.psv,.txt';

export function salesFileError(
    file: File,
    maxKilobytes: number,
): string | undefined {
    if (!/\.(csv|tsv|psv|txt)$/i.test(file.name)) {
        return 'Choose a CSV, TSV, PSV, or delimited text export.';
    }
    if (file.size > maxKilobytes * 1024) {
        const limit = (maxKilobytes / 1024).toLocaleString();
        return (
            'The file exceeds the ' +
            limit +
            ' MiB upload limit. Split the export between complete sales.'
        );
    }
}
