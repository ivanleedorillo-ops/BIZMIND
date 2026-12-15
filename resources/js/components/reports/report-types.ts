export type ReportViewMode = 'executive' | 'comprehensive' | 'action_plan';

export type Evidence = {
    label: string;
    value: string | number | null;
    unit: string;
    period: string | null;
};

export type LegacyAction = {
    id?: string;
    owner?: string;
    stage?: string;
    decision?: string;
    action: string;
    objective: string;
    priority: string;
    effort: string;
    timeline: string;
    steps: string[];
    kpi: string;
    risk: string;
    assumption?: string;
    hypothesis?: string;
    evidence_ids: string[];
};

export type ConsultancyCover = {
    report_title: string;
    report_reference: string;
    report_version: string;
    prepared_by: string;
    generated_at: string;
    business_name: string;
    industry: string;
    industry_code: string;
    currency: string;
    timezone: string;
    sales_source: string;
    period_from: string | null;
    period_to: string | null;
    period_days: number;
    is_undated?: boolean;
    optional_reporting_period?: { start: string; end: string } | null;
    dataset_revision: number;
    workflow_id: number;
    provider_mode: string;
    completeness_status: string;
};

export type ExecutiveSummaryData = {
    headline: string;
    key_findings: {
        title: string;
        detail: string;
        evidence_ids: string[];
    }[];
    priority_decisions: {
        recommendation_id: string;
        title: string;
        readiness: string;
        owner: string;
        duration: string;
    }[];
    recommended_direction: string;
};

export type HealthDimension = {
    category: string;
    status: string;
    evidence: string;
    interpretation: string;
    implication: string;
    recommended_response: string;
    evidence_ids: string[];
};

export type CapabilityItem = {
    key: string;
    label: string;
    /** 'supported' | 'provisional' | 'unsupported' */
    status: string;
    reason: string;
};

export type DataQualitySection = {
    dataset_type: string;
    reporting_frequency: string;
    is_undated?: boolean;
    recorded_days: number;
    confirmed_days: number;
    total_days: number;
    recorded_pct: number;
    confirmed_pct: number;
    costed_lines: number;
    sale_lines: number;
    quality_score: number | null;
    quality_label: string | null;
    synthetic_transactions: boolean;
    warnings: string[];
    capabilities: CapabilityItem[];
    recommendations: string[];
};

export type MonthlyPoint = {
    month: string;
    revenue: string;
    gross_profit: string | null;
    gross_margin_pct: string | null;
    active_days: number;
    lines: number;
};

export type WeeklyPoint = {
    week_start: string;
    week_end: string;
    revenue: string;
};

export type FinancialMetrics = {
    gross_sales: string | null;
    discounts: string | null;
    discount_rate_pct: string | null;
    net_revenue: string | null;
    cogs: string | null;
    gross_profit: string | null;
    gross_margin_pct: string | null;
    transactions: number | null;
    synthetic_transactions: boolean;
    line_count: number;
    costed_lines: number;
    cost_coverage_pct: string | number;
    average_transaction_value: string | null;
    average_line_value: string | null;
    weekly_avg_revenue: string | null;
    monthly_avg_revenue: string | null;
    peak_period: { period: string; revenue: string } | null;
    lowest_period: { period: string; revenue: string } | null;
    volatility_cv_pct: string | null;
    volatility_label: string;
    monthly_series: MonthlyPoint[];
    weekly_series: WeeklyPoint[];
    unavailable_fields: string[];
};

export type FinancialAnalysisSection = {
    metrics: FinancialMetrics;
    interpretations: {
        name: string;
        value: string;
        meaning: string;
        implication: string;
        next_step: string;
    }[];
    terminology_safeguards: string[];
};

export type SalesComparison = {
    key: string;
    label: string;
    current_period: string;
    previous_period: string;
    current_revenue: string | null;
    previous_revenue: string | null;
    growth_pct: string | null;
    status: string;
    note: string;
};

export type WeekdayDay = {
    weekday: string;
    observations: number;
    average_revenue: string | null;
};

export type WeekdayAnalysis = {
    supported: boolean;
    basis?: string;
    weekday_avg?: string | null;
    weekend_avg?: string | null;
    weekend_lift_pct?: string | null;
    strongest_day?: WeekdayDay | null;
    weakest_day?: WeekdayDay | null;
    days?: WeekdayDay[];
    note?: string;
};

export type SalesIntelligenceSection = {
    comparisons: SalesComparison[];
    weekday_analysis: WeekdayAnalysis;
    monthly_series: MonthlyPoint[];
    weekly_series: WeeklyPoint[];
    peak_period: { period: string; revenue: string } | null;
    lowest_period: { period: string; revenue: string } | null;
    volatility_cv_pct: string | null;
    volatility_label: string;
    seasonality_note: string;
};

export type ProductMatrixItem = {
    id: number;
    name: string;
    sku: string | null;
    category: string;
    revenue: string;
    quantity: string | null;
    gross_profit: string | null;
    gross_margin_pct: string | null;
    revenue_share_pct: string | null;
    profit_share_pct: string | null;
    active_months: number;
    /** 'star' | 'revenue_driver' | 'profit_opportunity' | 'requires_review' | 'insufficient_info' */
    classification: string;
};

export type CategorySummaryItem = {
    name: string;
    revenue: string;
    revenue_share_pct: string | null;
    gross_profit: string | null;
    gross_margin_pct: string | null;
    product_count: number;
};

export type ProductIntelligenceSection = {
    supported: boolean;
    total_products?: number;
    total_categories?: number;
    concentration?: {
        top1_pct: string | null;
        top3_pct: string | null;
        top5_pct: string | null;
    };
    thresholds?: {
        median_revenue: string | null;
        median_margin_pct: string | null;
        methodology: string;
    };
    top_by_revenue?: ProductMatrixItem[];
    top_by_quantity?: ProductMatrixItem[];
    top_by_profit?: ProductMatrixItem[];
    top_by_margin?: ProductMatrixItem[];
    lowest_by_revenue?: ProductMatrixItem[];
    lowest_by_margin?: ProductMatrixItem[];
    quadrants?: {
        star: ProductMatrixItem[];
        revenue_driver: ProductMatrixItem[];
        profit_opportunity: ProductMatrixItem[];
        requires_review: ProductMatrixItem[];
        insufficient_info: ProductMatrixItem[];
    };
    categories?: CategorySummaryItem[];
};

export type MarketingCampaign = {
    id: string;
    name: string;
    opportunity: string;
    evidence_ids: string[];
    objective: string;
    products: string[];
    audience_hypothesis: string;
    channels: string[];
    steps: string[];
    resources: string;
    budget: string;
    kpis: string[];
    proposed_target: string;
    duration: string;
    risks: string;
    mitigation: string;
    review_schedule: string;
};

export type SwotItem = {
    point: string;
    basis: string;
    evidence_ids: string[];
};

export type SwotSection = {
    strengths: SwotItem[];
    weaknesses: SwotItem[];
    opportunities: SwotItem[];
    threats: SwotItem[];
};

export type ForecastOutlookSection = {
    ready: boolean;
    basis?: string;
    granularity?: string;
    model?: string | null;
    cutoff?: string;
    horizon_count?: number;
    horizon_unit?: string;
    horizon_total?: string | null;
    mae?: string | null;
    rmse?: string | null;
    mape?: string | null;
    has_range?: boolean;
    reliability_label?: string;
    plain_english?: string;
    limitations?: string[];
    implications?: string;
};

export type ScenarioItem = {
    key: string;
    label: string;
    rev_delta_pct: number;
    margin_delta_pp: number;
    monthly_revenue: string;
    quarterly_revenue: string | null;
    gross_margin_pct: string | null;
    monthly_gross_profit: string | null;
    quarterly_gross_profit: string | null;
    assumptions: string;
};

export type ScenariosSection = {
    supported: boolean;
    is_undated?: boolean;
    basis_label?: string;
    reason?: string;
    disclaimer?: string;
    currency?: string;
    scale?: number;
    baseline?: {
        monthly_revenue: string;
        gross_margin_pct: string | null;
        monthly_gross_profit: string | null;
    } | null;
    items?: ScenarioItem[];
};

export type RiskRegisterItem = {
    title: string;
    category: string;
    basis: string;
    impact: string;
    severity: string;
    likelihood: string;
    mitigation: string;
    owner: string;
    review_frequency: string;
    early_warning: string;
};

export type DetailedRecommendation = {
    id: string;
    title: string;
    category: string;
    opportunity: string;
    evidence_ids: string[];
    why_it_matters: string;
    objective: string;
    priority: string;
    readiness: string;
    steps: string[];
    owner: string;
    duration: string;
    resources: string;
    budget: string;
    measurable_objectives: string[];
    potential_benefits: string;
    risks: string;
    risk_mitigation: string;
    dependencies: string;
    decision_rule: string;
    review_schedule: string;
    data_limitations: string;
};

export type RoadmapPhase = {
    phase: string;
    theme: string;
    actions: {
        title: string;
        recommendation_id: string;
        objective: string;
        tasks: string[];
        owner: string;
        start: string;
        target: string;
        dependencies: string;
        resources: string;
        kpi_ref: string;
        success_criteria: string;
        review_method: string;
    }[];
};

export type KpiItem = {
    name: string;
    definition: string;
    baseline: string;
    baseline_period: string;
    proposed_target: string;
    formula: string;
    unit: string;
    frequency: string;
    owner: string;
    review_date: string;
    recommendation_id: string;
    required_data: string;
    limitations: string;
};

export type BudgetPlanningSection = {
    disclaimer: string;
    gross_margin_pct: string | null;
    break_even_formula: string;
    initiatives: {
        initiative: string;
        recommendation_id: string;
        employee_involvement: string;
        resources: string;
        budget_guidance: string;
        approval_requirement: string;
        dependencies: string;
    }[];
};

export type DecisionRule = {
    trigger: string;
    action: string;
    basis: string;
};

export type TeamMemberSummary = {
    code: string;
    name: string;
    role: string;
    responsibilities: string;
    key_findings: string;
    limitations: string;
};

export type ExecutiveConclusionSection = {
    overall_direction: string;
    what_to_do_next: string[];
    medium_term_objectives: string;
    key_risks_to_monitor: string;
    next_review_period: string;
    additional_data_needed: string[];
};

export type ValidationAudit = {
    passed: boolean;
    checks_run: number;
    checks: string[];
    adjustments: string[];
    validated_at: string;
};

export type ConsultancyReport = {
    report_version: string;
    cover: ConsultancyCover;
    executive_summary: ExecutiveSummaryData;
    health_assessment: HealthDimension[];
    data_quality: DataQualitySection;
    financial_analysis: FinancialAnalysisSection;
    sales_intelligence: SalesIntelligenceSection;
    product_intelligence: ProductIntelligenceSection;
    marketing_strategies: MarketingCampaign[];
    swot: SwotSection;
    forecast_outlook: ForecastOutlookSection;
    scenarios: ScenariosSection;
    risk_register: RiskRegisterItem[];
    recommendations: DetailedRecommendation[];
    roadmap_30_60_90: RoadmapPhase[];
    kpi_framework: KpiItem[];
    budget_planning: BudgetPlanningSection;
    decision_framework: DecisionRule[];
    team_summary: TeamMemberSummary[];
    executive_conclusion: ExecutiveConclusionSection;
    validation?: ValidationAudit;
};

export type Plan = {
    summary: string;
    readiness?: { title: string; checks: string[] };
    actions: LegacyAction[];
    evidence: {
        items: Record<string, Evidence>;
        quality: {
            confirmed_days: number;
            recorded_days?: number;
            recorded_pct?: number;
            confirmed_pct?: number;
            coverage_status?: string;
            dataset_type?: string;
            days: number;
            source_count: number;
            costed_lines: number;
            sale_lines: number;
        };
    };
    review: {
        accepted: string[];
        rejected: string[];
        unresolved_roles: string[];
    };
    consultancy?: ConsultancyReport;
};

export type ReportContext = {
    currency: string;
    timezone: string;
    from: string;
    to: string;
    industry?: string | null;
    businessType?: string | null;
    sales: {
        revenue: string | null;
        transactions: number | null;
        average: string | null;
        grossProfit: string | null;
        grossMargin: string | null;
        growth: string | null;
        provisionalGrowth?: string | null;
        growthStatus?: string | null;
    };
    products: {
        id: number;
        name: string;
        revenue: string | null;
        quantity: string | null;
    }[];
    sources: { name: string; system: string; revision: number; url: string }[];
    forecast: {
        cutoff: string;
        model: string | null;
        granularity?: string;
        basis?: string;
        eligibleWeeks: number;
        requiredWeeks: number;
        history?: {
            from: string;
            to: string;
            revenue: string | null;
            confirmed_days?: number;
        }[];
        projection: {
            from: string;
            to: string;
            value: string;
            lower: string | null;
            upper: string | null;
        }[];
        mae: string | null;
        rmse: string | null;
        mape?: string | null;
    };
};
