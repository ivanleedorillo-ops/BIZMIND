<?php

namespace App\Models;

use App\Enums\BusinessRole;
use Database\Factories\BusinessFactory;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Business extends Model
{
    /** @use HasFactory<BusinessFactory> */
    use HasFactory, SoftDeletes;

    protected $fillable = ['business_type_id', 'name', 'currency_code', 'timezone', 'operating_model'];

    /** @return BelongsTo<BusinessType, $this> */
    public function businessType(): BelongsTo
    {
        return $this->belongsTo(BusinessType::class);
    }

    /** @return HasMany<BusinessMember, $this> */
    public function members(): HasMany
    {
        return $this->hasMany(BusinessMember::class);
    }

    /** @return HasMany<BusinessInvitation, $this> */
    public function invitations(): HasMany
    {
        return $this->hasMany(BusinessInvitation::class);
    }

    /** @return HasMany<AuditLog, $this> */
    public function auditLogs(): HasMany
    {
        return $this->hasMany(AuditLog::class);
    }

    /** @return HasMany<Category, $this> */
    public function categories(): HasMany
    {
        return $this->hasMany(Category::class);
    }

    /** @return HasMany<Product, $this> */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    /** @return HasMany<DataImport, $this> */
    public function imports(): HasMany
    {
        return $this->hasMany(DataImport::class);
    }

    /** @return HasMany<ImportProfile, $this> */
    public function importProfiles(): HasMany
    {
        return $this->hasMany(ImportProfile::class);
    }

    /** @return HasMany<ProductNameAlias, $this> */
    public function productNameAliases(): HasMany
    {
        return $this->hasMany(ProductNameAlias::class);
    }

    /** @return HasMany<SalesSummary, $this> */
    public function salesSummaries(): HasMany
    {
        return $this->hasMany(SalesSummary::class);
    }

    /** @return HasMany<Sale, $this> */
    public function sales(): HasMany
    {
        return $this->hasMany(Sale::class);
    }

    /** @return HasMany<AnalyticsResult, $this> */
    public function analyticsResults(): HasMany
    {
        return $this->hasMany(AnalyticsResult::class);
    }

    /** @return HasMany<Forecast, $this> */
    public function forecasts(): HasMany
    {
        return $this->hasMany(Forecast::class);
    }

    /** @return HasMany<AiWorkflow, $this> */
    public function workflows(): HasMany
    {
        return $this->hasMany(AiWorkflow::class);
    }

    /** @return HasMany<StrategicPlan, $this> */
    public function reports(): HasMany
    {
        return $this->hasMany(StrategicPlan::class);
    }

    public function roleFor(User $user): ?BusinessRole
    {
        return $this->members()->whereBelongsTo($user)->first()?->role;
    }

    /** @param Builder<Business> $query */
    #[Scope]
    protected function accessibleBy(Builder $query, User $user): void
    {
        $query->whereHas('members', fn (Builder $members) => $members->whereBelongsTo($user));
    }
}
