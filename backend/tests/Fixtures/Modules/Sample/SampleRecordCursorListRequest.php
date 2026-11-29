<?php

namespace Tests\Fixtures\Modules\Sample;

/**
 * El mismo listado en modo cursor, ordenado por fecha como el libro de
 * movimientos.
 */
class SampleRecordCursorListRequest extends SampleRecordListRequest
{
    protected function usesCursor(): bool
    {
        return true;
    }

    protected function sorts(): array
    {
        return ['occurred_at', 'id'];
    }

    protected function defaultSort(): string
    {
        return '-occurred_at';
    }
}
