<?php

namespace App\Services;

use App\Models\Business;
use FilesystemIterator;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use SplFileInfo;
use Throwable;

final class BusinessUploadPurge
{
    public function purge(int $businessId): bool
    {
        try {
            DB::transaction(function () use ($businessId) {
                $pending = DB::table('business_upload_purges')->where('business_id', $businessId);
                if ($pending->lockForUpdate()->first() === null) {
                    return;
                }

                if ($businessId < 1 || Business::withTrashed()->whereKey($businessId)->exists()) {
                    throw new RuntimeException('Upload cleanup requires a permanently deleted business.');
                }

                $disk = Storage::disk('sales_imports');
                $this->verifyDirectory($disk, $businessId);
                if (! $disk->deleteDirectory((string) $businessId)) {
                    throw new RuntimeException('Private business uploads could not be removed.');
                }

                $pending->delete();
            });

            return true;
        } catch (Throwable $exception) {
            report($exception);

            return false;
        }
    }

    private function verifyDirectory(FilesystemAdapter $disk, int $businessId): void
    {
        // SalesImports writes flat files into the numeric business directory on the local disk.
        $root = realpath($disk->path(''));
        $path = $disk->path((string) $businessId);
        $resolved = realpath($path);
        if (is_link($path) || ($resolved !== false && ($root === false || $resolved !== $root.DIRECTORY_SEPARATOR.$businessId || ! is_dir($resolved)))) {
            throw new RuntimeException('Private upload directory is outside the expected location.');
        }
        if ($resolved !== false) {
            foreach (new FilesystemIterator($resolved, FilesystemIterator::SKIP_DOTS) as $entry) {
                if (! $entry instanceof SplFileInfo || $entry->isLink() || ! $entry->isFile()) {
                    throw new RuntimeException('Private upload cleanup encountered an unexpected entry.');
                }
            }
        }
    }

    public function retryPending(): int
    {
        $failures = 0;
        DB::table('business_upload_purges')->chunkById(100, function ($rows) use (&$failures) {
            foreach ($rows as $row) {
                if (! $this->purge((int) $row->business_id)) {
                    $failures++;
                }
            }
        }, 'business_id');

        return $failures;
    }
}
