<?php

namespace App\Enums;

enum WorkflowRole: string
{
    case Data = 'A01';
    case Sales = 'A02';
    case Marketing = 'A03';
    case Review = 'A04';
    case Strategy = 'A05';

    public function label(): string
    {
        return match ($this) {
            self::Data => 'Data Engineer',
            self::Sales => 'Sales and Financial Analyst',
            self::Marketing => 'Marketing and Growth Analyst',
            self::Review => 'Chief Analyst',
            self::Strategy => 'Executive Business Strategist',
        };
    }
}
