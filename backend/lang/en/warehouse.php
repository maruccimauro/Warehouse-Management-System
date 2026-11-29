<?php

return [
    'aisle_range_inverted' => 'The last aisle must be equal to or after the first aisle.',
    'too_many_locations' => 'The template generates more than :max locations; split it into smaller batches.',
    'warehouse_inactive' => [
        'title' => 'The warehouse is inactive.',
        'detail' => 'Warehouse :code is inactive and does not accept operations.',
    ],
    'warehouse_not_empty' => [
        'title' => 'The warehouse has stock.',
        'detail' => 'Warehouse :code has physical stock and cannot be deactivated.',
    ],
    'location_not_empty' => [
        'title' => 'The location has stock.',
        'detail' => 'Location :code has physical stock and cannot be deactivated.',
    ],
];
