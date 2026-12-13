<?php

namespace App\Http\Controllers;

use App\Services\Workflows\HqActivity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Broadcast;

class HqBroadcastController extends Controller
{
    public function __invoke(Request $request, HqActivity $activity): JsonResponse
    {
        abort_unless($activity->realtime(), 404);
        $request->validate([
            'socket_id' => ['required', 'string', 'regex:/\A[0-9]{1,18}\.[0-9]{1,18}\z/'],
            'channel_name' => ['required', 'string', 'regex:/\Aprivate-biz\.[1-9][0-9]{0,17}\.workflow\.[1-9][0-9]{0,17}\.[a-f0-9]{24}\z/'],
        ]);
        $broadcaster = Broadcast::connection('reverb');
        $broadcaster->channel(HqActivity::CHANNEL, $activity->authorize(...));

        return response()->json($broadcaster->auth($request));
    }
}
