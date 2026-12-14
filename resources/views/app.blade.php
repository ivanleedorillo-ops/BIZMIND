<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" @class(['dark' => ($appearance ?? 'light') === 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        {{-- Inline script to apply saved explicit light/dark preference before first paint (migrating legacy "system" to "light") --}}
        <script>
            (function() {
                try {
                    var stored = localStorage.getItem('appearance');
                    if (stored === 'system') {
                        stored = 'light';
                        localStorage.setItem('appearance', 'light');
                    }
                    var appearance = stored === 'dark' || stored === 'light'
                        ? stored
                        : '{{ ($appearance ?? "light") === "dark" ? "dark" : "light" }}';
                    var isDark = appearance === 'dark';
                    document.documentElement.classList.toggle('dark', isDark);
                    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
                } catch (e) {}
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: #f4f5ef;
            }

            html.dark {
                background-color: #131f1e;
            }
        </style>

        <link rel="icon" href="/favicon.svg" type="image/svg+xml">
        <link rel="icon" href="/images/app-icon.png" type="image/png" sizes="64x64">
        <link rel="apple-touch-icon" href="/images/brand/bizmind-mark-192.png">

        @fonts

        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ config('app.name', 'BIZMIND') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>
