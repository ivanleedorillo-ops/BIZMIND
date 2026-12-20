export type GalleryItem = {
    id: string;
    category: string;
    title: string;
    caption: string;
    assetPath: string;
    alt: string;
    badge: string;
};

export const GALLERY_ITEMS: readonly GalleryItem[] = [
    {
        id: 'hq-light',
        category: 'AI Headquarters',
        title: 'Single-Page Pixel AI Headquarters (Daytime Office)',
        caption:
            'Full-viewport Phaser 3 isometric office with 11 furnished rooms, 5-agent workforce bar, collapsible inspector, and bottom workspace dock running on synthetic HarvestMart Demo data.',
        assetPath: 'assets/captures/hq-workspace-light.png',
        alt: 'BIZMIND AI Headquarters in Daytime Office light theme displaying the 11-room pixel-art office, five agent status cards, and right inspector',
        badge: 'Light Theme',
    },
    {
        id: 'hq-dark',
        category: 'AI Headquarters',
        title: 'Single-Page Pixel AI Headquarters (Nighttime Office)',
        caption:
            'Calm Nighttime Office theme preserving warm contrast, live task indicators, and full workspace navigation without neon glare.',
        assetPath: 'assets/captures/hq-workspace-dark.png',
        alt: 'BIZMIND AI Headquarters in Nighttime Office dark theme with warm sage accents and dark architectural workspace surfaces',
        badge: 'Dark Theme',
    },
    {
        id: 'analytics',
        category: 'Sales Overview',
        title: 'Sales Analytics & Confirmed Coverage Dashboard',
        caption:
            'Exact BigDecimal revenue, transaction counts, gross profit, gross margin, coverage completeness bars, and period selectors.',
        assetPath: 'assets/captures/ui-analytics.png',
        alt: 'BIZMIND Sales Analytics dashboard showing confirmed 365 of 365 days coverage, net revenue, transactions, gross profit, and margin KPIs',
        badge: 'BigDecimal v11',
    },
    {
        id: 'forecast',
        category: 'Revenue Forecast',
        title: 'Rolling-Origin Statistical Revenue Forecast',
        caption:
            'Transparent four-week projection showing selected causal model, holdout MAE, usable confirmed history, and forecast freshness.',
        assetPath: 'assets/captures/ui-forecast.png',
        alt: 'BIZMIND Revenue Forecast view showing four-week projected total, selected statistical model, holdout MAE, and confidence range chart',
        badge: 'Causal Holdout',
    },
    {
        id: 'import',
        category: 'CSV Import',
        title: 'Mira — Smart CSV Inspection & Coverage Confirmation',
        caption:
            'Automatic structure detection, quality score, transformation audit, and explicit reporting completeness confirmation before committing.',
        assetPath: 'assets/captures/ui-import.png',
        alt: 'BIZMIND CSV Import review screen showing Mira Data Intelligence summary, 100/100 readiness score, and reporting completeness confirmation',
        badge: 'Smart Import',
    },
    {
        id: 'report',
        category: 'Strategic Reports',
        title: '20-Section Validated Strategic Business Report',
        caption:
            'Switch between Executive Overview, 20-Section Comprehensive Report, and Action Plan & Roadmap with JSON export and A4 print/PDF layout.',
        assetPath: 'assets/captures/ui-report-cover.png',
        alt: 'BIZMIND Strategic Business Report interface showing table of contents, executive summary, evidence-linked callouts, and export actions',
        badge: '21-Check Validated',
    },
];
