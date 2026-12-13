<?php

namespace App\Enums;

enum ForecastStatus: string
{
    case Ready = 'ready';
    case InsufficientHistory = 'insufficient_history';
}
