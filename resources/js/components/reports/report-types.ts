export type ReportViewMode = 'executive' | 'comprehensive' | 'action_plan';

export type Evidence = {
    label: string;
    value?: string | number | null;
    unit?: string | null;
    period?: string | null;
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
    analysis_scope?: {
        preset: string;
        label: string;
        from: string | null;
        to: string | null;
        days: number;
        group: string | null;
        range_label?: string | null;
        basis?: string;
        warnings?: string[];
    } | null;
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
    active_days: number | null;
    lines: number;
};

export type WeeklyPoint = {
    week_start: string;
    week_end: string;
    revenue: string;
};

export type FinancialMetrics = {
    gross_sales: string | null;
    returns_refunds?: string | null;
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
    revenue_drivers?: RevenueDrivers | null;
    profit_leakage?: ProfitLeakage | null;
    trading?: TradingEvidence | null;
    terminology_safeguards: string[];
};

type TradingPeriod = {
    from: string | null;
    to: string | null;
    lines: number;
    units: string;
    net_revenue: string;
    product_cost: string | null;
    discounts: string;
    gross_profit: string | null;
    gross_margin_pct: string | null;
    gross_profit_per_unit: string | null;
    list_price_weighted: string | null;
    realized_price_weighted: string | null;
};

type ReceiptMetrics = {
    receipts: number;
    net_revenue: string;
    gross_profit: string | null;
    average_receipt: string;
    average_gross_profit_per_receipt: string | null;
    average_units_per_receipt: string;
    average_products_per_receipt: string;
    single_product_receipts: number;
    multi_product_receipts: number;
    observed_pairs: { products: string[]; receipts: number }[];
};

export type TradingEvidence = {
    supported: boolean;
    known_cost_lines?: number;
    recent_from?: string;
    recent_to?: string;
    baseline_from?: string;
    baseline_to?: string | null;
    note: string;
    cost_changes?: {
        sku: string;
        name: string;
        product_revenue: string;
        earliest_unit_cost: string;
        latest_unit_cost: string;
        unit_cost_change?: string;
        unit_cost_change_pct: string | null;
        weighted_unit_cost: string | null;
        margin_change_pp?: string | null;
        method?: string;
        note?: string;
        before: TradingPeriod;
        after: TradingPeriod;
        higher_cost_at_observed_units: string;
    }[];
    historical_cost_changes?: {
        sku: string;
        name: string;
        category?: string;
        product_revenue: string;
        earliest_unit_cost: string;
        latest_unit_cost: string;
        unit_cost_change?: string;
        unit_cost_change_pct: string | null;
        weighted_unit_cost: string | null;
        margin_change_pp?: string | null;
        method?: string;
        method_label?: string;
        comparable_period_before?: string;
        comparable_period_after?: string;
        comparable_units?: string;
        comparable_units_basis?: string;
        is_estimated_impact?: boolean;
        estimated_cost_impact?: string;
        impact_note?: string;
        note?: string;
        before: TradingPeriod;
        after: TradingPeriod;
        higher_cost_at_observed_units: string;
        endpoint_regime?: {
            method: string;
            earliest_unit_cost: string;
            latest_unit_cost: string;
            unit_cost_change: string;
            unit_cost_change_pct: string | null;
            before_from: string;
            before_to: string;
            after_from: string;
            after_to: string;
        } | null;
    }[];
    historical_cost_method?: string;
    historical_cost_method_label?: string;
    historical_cost_note?: string;
    historical_cost_pressure_by_category?: {
        category: string;
        sku_count: number;
        skus: {
            name: string;
            sku: string;
            estimated_cost_impact: string;
            unit_cost_change_pct: string | null;
        }[];
        estimated_cost_impact: string;
        comparable_units: string;
        product_revenue: string;
        latest_year: string;
        is_estimated_impact?: boolean;
    }[];
    historical_cost_scope?: { from: string; to: string } | null;
    loss_making_sales?: {
        sku: string;
        name: string;
        loss: TradingPeriod;
        affected_receipts: number | null;
        zero_profit_lines: number;
        historical_margin_pct: string | null;
        recent_margin_pct: string | null;
        share_of_recent_sales_pct: string | null;
    }[];
    receipts?: {
        previous_period: string;
        current_period: string;
        status: string;
        prior: ReceiptMetrics;
        recent: ReceiptMetrics;
        revenue_change_pct: string | null;
        gross_profit_change_pct: string | null;
        receipt_count_effect: string;
        average_receipt_effect: string;
        rounding_residual: string;
    } | null;
};

export type PartialPeriod = {
    starts_mid_month: boolean;
    ends_mid_month: boolean;
    label: string | null;
};

export type HorizonCoverage = {
    current_recorded_days: number | null;
    previous_recorded_days: number | null;
    current_confirmed_days?: number | null;
    previous_confirmed_days?: number | null;
    current_recorded_pct: number | null;
    previous_recorded_pct: number | null;
    window_days: number | null;
    comparable: boolean;
};

export type HorizonComparison = {
    key: string;
    label: string;
    relevance: string;
    current_period: string;
    previous_period: string;
    current_revenue: string | null;
    previous_revenue: string | null;
    growth_pct: string | null;
    status: string;
    note: string;
    basis: string;
    coverage: HorizonCoverage | null;
    partial: PartialPeriod | null;
};

export type HorizonSection = {
    supported: boolean;
    basis: string;
    items: HorizonComparison[];
    note: string;
};

export type RevenueDriverWindow = {
    current_revenue: string;
    previous_revenue: string;
    current_units: string;
    previous_units: string;
    current_average_net_price: string;
    previous_average_net_price: string;
    volume_effect: string;
    price_mix_effect: string;
    rounding_residual: string;
    total_change: string;
    interpretation: string;
    note: string;
};

export type ProductMomentumItem = {
    name: string;
    category: string;
    first_half_revenue: string;
    second_half_revenue: string;
    change: string;
    contribution_pct: string | null;
};

export type ProductMomentum = {
    supported: boolean;
    comparison_method?: string;
    comparison_label?: string;
    first_half_from?: string | null;
    first_half_to?: string | null;
    second_half_from?: string | null;
    second_half_to?: string | null;
    gainers: ProductMomentumItem[];
    decliners: ProductMomentumItem[];
    total_change: string | null;
    note: string;
};

export type RevenueDrivers = {
    supported: boolean;
    status: string;
    basis: string;
    window: RevenueDriverWindow | null;
    product_momentum: ProductMomentum;
    note: string;
};

export type ProfitLeakageProduct = {
    name: string;
    category: string;
    revenue: string;
    gross_sales?: string;
    discounts?: string;
    discount_rate_pct?: string | null;
    gross_profit?: string;
    gross_margin_pct?: string;
    company_margin_pct?: string;
    margin_gap_pp?: string;
    benchmark_profit_difference?: string;
    gap_vs_company_margin?: string;
};

export type ProfitLeakage = {
    supported: boolean;
    discount_cost: string | null;
    discount_rate_pct: string | null;
    margin_gap_products: ProfitLeakageProduct[];
    negative_margin_products: ProfitLeakageProduct[];
    top_discount_products: ProfitLeakageProduct[];
    top_discount_categories: {
        name: string;
        discounts: string;
        revenue: string;
    }[];
    uncosted_revenue_share_pct: string | null;
    recovery: {
        one_point_of_gross_sales: string | null;
        ten_percent_of_discounts: string | null;
    };
    note: string;
};

export type ForecastFreshness = {
    ready: boolean;
    status: string;
    generated_at?: string | null;
    generated_date?: string | null;
    age_days?: number | null;
    latest_sales_date?: string | null;
    latest_confirmed_date?: string | null;
    dataset_status?: string;
    dataset_age_days?: number | null;
    cutoff?: string | null;
    cutoff_lag_days?: number | null;
    expected_lag_days?: number;
    cutoff_status?: string;
    generation_status?: string;
    basis?: string;
    granularity?: string;
    note?: string;
    refresh_recommendation?: string;
    as_of?: string;
    cutoff_age_days?: number | null;
    calendar_status?: string;
    elapsed_periods?: number;
    ongoing_periods?: number;
    upcoming_periods?: number;
    upcoming_total?: string | null;
    next_review_on?: string | null;
    periods?: {
        from: string;
        to: string;
        value: string;
        actual: string | null;
        status:
            | 'elapsed_actuals_available'
            | 'elapsed_actuals_unavailable'
            | 'ongoing'
            | 'upcoming';
        review_on: string | null;
    }[];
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
    coverage?: HorizonCoverage | null;
    partial?: PartialPeriod | null;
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
    horizons?: HorizonSection | null;
    partial_period?: PartialPeriod | null;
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
    baseline_mae?: string | null;
    training_window_comparison?: {
        origins: number;
        horizon: number;
        standard_weeks: number;
        available_weeks: number;
        standard_scores: {
            model: string;
            label: string;
            mae: string;
            mape: string | null;
        }[];
        longer_scores: {
            model: string;
            label: string;
            mae: string;
            mape: string | null;
        }[];
    } | null;
    structural_change?: {
        detected: boolean;
        direction: string;
        trailing_12w_mean: string | null;
        prior_40w_mean: string | null;
        shift_pct: string | null;
        note: string;
    } | null;
    uncertainty_disclosure?: {
        elevated: boolean;
        severity: string;
        headline: string;
        points: string[];
    } | null;
    analytical_boundaries?: {
        confirmed_actuals: string;
        statistical_point_forecast: string;
        historical_error_range: string;
        conditional_operating_scenarios: string;
    } | null;
    has_range?: boolean;
    reliability_label?: string;
    plain_english?: string;
    limitations?: string[];
    implications?: string;
    freshness?: ForecastFreshness | null;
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
    baseline_period?: {
        from?: string | null;
        to?: string | null;
        label?: string;
    } | null;
    method?: string;
    limitations?: string;
    reason?: string;
    disclaimer?: string;
    currency?: string;
    scale?: number;
    baseline?: {
        monthly_revenue: string;
        gross_margin_pct: string | null;
        monthly_gross_profit: string | null;
    } | null;
    historical_baseline?: {
        monthly_revenue: string;
        gross_margin_pct: string | null;
        period?: string;
        method?: string;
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
    phase_note?: string | null;
    actions: {
        title: string;
        recommendation_id: string;
        objective: string;
        justification?: string;
        evidence_ids?: string[];
        tasks: string[];
        owner: string;
        start: string;
        target: string;
        dependencies: string;
        resources: string;
        kpi_ref: string;
        success_criteria: string;
        decision_criterion?: string;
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
    review_warnings?: string[];
    recommendation_coverage?: {
        recommendations: number;
        roadmap_covered: number;
        kpi_covered: number;
        roadmap_gaps_closed: number;
        kpi_gaps_closed: number;
    };
    validated_at: string;
};

export type ShippingRiskRow = {
    label: string;
    dimension?: string;
    net_revenue: string;
    revenue_share_pct: string | null;
    shipping: string | null;
    shipping_rate_pct: string | null;
    gross_profit?: string | null;
    after_shipping: string | null;
    after_shipping_margin_pct: string | null;
    prior_shipping_rate_pct?: string | null;
    shipping_rate_change_pp?: string | null;
    high_cost_flag?: boolean;
};

export type ShippingRisksSection = {
    supported: boolean;
    scope?: { from: string; to: string };
    by_region: ShippingRiskRow[];
    by_channel: ShippingRiskRow[];
    hotspots: ShippingRiskRow[];
    note: string;
};

export type CreditIntelligenceRow = {
    label: string;
    credit_notes: number;
    completed_purchases: number;
    credit_doc_ratio_pct: string | null;
    signed_credit_net?: string;
    abs_credit_net: string;
    completed_sales_net: string;
    credit_value_ratio_pct: string | null;
    returned_units?: string;
    sold_units?: string;
    credit_unit_ratio_pct?: string | null;
    peak_year?: {
        year: string;
        credit_notes: number;
        completed_purchases: number;
        credit_doc_ratio_pct: string | null;
    } | null;
    latest_year?: {
        year: string;
        credit_notes: number;
        completed_purchases: number;
        credit_doc_ratio_pct: string | null;
    } | null;
};

export type CreditIntelligenceSection = {
    supported: boolean;
    scope: { from: string; to: string };
    totals: {
        credit_notes: number;
        completed_purchases: number;
        credit_doc_ratio_pct: string | null;
        signed_credit_net: string;
        abs_credit_net: string;
        completed_sales_net: string;
        credit_value_ratio_pct: string | null;
        returned_units: string;
        sold_units: string;
        credit_unit_ratio_pct: string | null;
    };
    denominators: Record<string, string>;
    by_category: CreditIntelligenceRow[];
    by_product: CreditIntelligenceRow[];
    by_channel: CreditIntelligenceRow[];
    by_region: CreditIntelligenceRow[];
    by_year: CreditIntelligenceRow[];
    top_exposure: CreditIntelligenceRow | null;
    note: string;
};

export type TrajectoryRow = {
    label: string;
    prior_revenue: string;
    current_revenue: string;
    change: string;
    growth_pct: string | null;
    growth_status: string;
    prior_share_pct: string | null;
    current_share_pct: string | null;
    share_shift_pp?: string | null;
    mix_shift_pp?: string | null;
    prior_gross_margin_pct?: string | null;
    current_gross_margin_pct?: string | null;
    prior_gross_margin?: string | null;
    current_gross_margin?: string | null;
    current_gross_profit?: string | null;
    gross_margin_unavailable_reason?: string | null;
    margin_change_pp: string | null;
    current_shipping: string | null;
    shipping_rate_pct?: string | null;
    current_after_shipping?: string | null;
    current_after_shipping_margin_pct?: string | null;
    current_after_shipping_margin?: string | null;
    after_shipping_margin_unavailable_reason?: string | null;
};

export type ChannelCategoryTrajectoriesSection = {
    from_year: number;
    to_year: number;
    channel?: TrajectoryRow[];
    category?: TrajectoryRow[];
    region?: TrajectoryRow[];
};

export type ConsultancyReport = {
    report_version: string;
    cover: ConsultancyCover;
    executive_summary: ExecutiveSummaryData;
    health_assessment: HealthDimension[];
    data_quality: DataQualitySection;
    financial_analysis: FinancialAnalysisSection;
    summary_performance?:
        | import('@/components/summary-performance').SummaryPerformanceData
        | null;
    transaction_dimensions?: import('@/components/document-performance').DocumentDimensions;
    shipping_risks?: ShippingRisksSection | null;
    credit_intelligence?: CreditIntelligenceSection | null;
    channel_category_trajectories?: ChannelCategoryTrajectoriesSection | null;
    sales_intelligence: SalesIntelligenceSection;
    customer_intelligence?:
        | import('@/components/customer-intelligence').CustomerIntelligenceData
        | null;
    customer_scenarios?: import('@/components/customer-intelligence').CustomerScenario[];
    historical_context?: {
        from?: string;
        to?: string;
        customers?: import('@/components/customer-intelligence').CustomerIntelligenceData;
    } | null;
    comparison_scopes?: Record<
        string,
        {
            from?: string | null;
            to?: string | null;
            date?: string | null;
            as_of?: string | null;
            status?: string | null;
        } | null
    >;
    customer_capabilities?: {
        source_identifiers: string;
        historical_source_identifiers: string;
        pseudonymous_accounts: string;
        repeat_purchases: string;
        historical_inactivity: string;
        demographics: string;
        inactivity_reasons: string;
        cancellation_and_permanent_churn: string;
    };
    operating_model?: { label: string; basis: string } | null;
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
            simulated_data?: boolean;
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
        growthDetail?: string | null;
        growthCoverage?: {
            current_recorded_days: number;
            previous_recorded_days: number;
            window_days: number;
            current_recorded_pct: number;
            previous_recorded_pct: number;
            comparable: boolean;
        } | null;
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
