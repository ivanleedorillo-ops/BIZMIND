<?php

namespace App\Http\Requests;

use App\Models\Business;
use App\Models\User;
use App\Services\Analytics\OperatingModel;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class BusinessProfileRequest extends FormRequest
{
    public const CURRENCIES = ['AUD', 'CAD', 'EUR', 'GBP', 'IDR', 'JPY', 'MYR', 'PHP', 'SGD', 'THB', 'USD', 'VND'];

    public function authorize(): bool
    {
        $business = $this->route('business');

        if ($business instanceof Business) {
            Gate::authorize('update', $business);
        }

        return $this->user() instanceof User;
    }

    /** @return array<string, array<int, mixed>> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'business_type_id' => ['required', 'integer', Rule::exists('business_types', 'id')],
            'currency_code' => ['required', Rule::in(self::CURRENCIES)],
            'timezone' => ['required', 'string', 'max:64', 'timezone:all'],
            'operating_model' => ['nullable', Rule::in(array_keys(OperatingModel::LABELS))],
        ];
    }
}
