export function csrfHeaders(): Record<string, string> {
    const entry = document.cookie
        .split('; ')
        .find((value) => value.startsWith('XSRF-TOKEN='));
    return entry
        ? {
              'X-XSRF-TOKEN': decodeURIComponent(
                  entry.slice('XSRF-TOKEN='.length),
              ),
          }
        : {};
}
