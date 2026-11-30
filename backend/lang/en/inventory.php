<?php

return [
    'insufficient_stock' => [
        'title' => 'There is not enough stock.',
        'detail' => 'Item :sku has :available units available in location :location and the operation requires :requested.',
    ],
    'reserved_stock_not_available' => [
        'title' => 'The stock is reserved.',
        'detail' => 'Item :sku has :reserved units reserved in location :location: :available remain available and the operation requires :requested.',
    ],
    'location_blocked' => [
        'title' => 'The location does not accept movements.',
        'detail' => 'Location :location is not active: it is blocked, being counted or inactive.',
    ],
    'location_capacity_exceeded' => [
        'title' => 'The operation exceeds the location capacity.',
        'detail' => 'Location :location holds up to :max units: it has :current and the operation adds :incoming.',
    ],
    'product_not_operable' => [
        'title' => 'The item status does not allow the operation.',
        'detail' => 'Item :sku is blocked: it only allows adjustments, physical inventory and reversals.',
    ],
    'reversal_exceeds_remaining' => [
        'title' => 'The reversal exceeds what remains to be reversed.',
        'detail' => 'The quantity to reverse on a line exceeds its unreversed balance.',
        'item_detail' => 'Item :item has :remaining units not yet reversed and the reversal requires :requested.',
    ],
    'duplicate_stock_in_items' => 'Item :item moves the same article in the same location as item :other: each stock row moves in a single item.',
    'same_source_and_destination' => [
        'title' => 'The source and the destination are the same location.',
        'detail' => 'Item :item transfers from location :location to itself.',
    ],
    'system_location_not_allowed' => [
        'title' => 'The system location does not allow this operation.',
        'detail' => 'Item :item has system location :location as its destination: only its documents load it.',
    ],
    'adjustment_item_not_pending' => [
        'title' => 'The adjustment item is no longer pending.',
        'detail' => 'Item :item is no longer pending approval: it was posted when the adjustment was created, or another user already approved or rejected it.',
    ],
    'stock_block_not_active' => [
        'title' => 'The stock block is already released.',
        'detail' => 'Block :block is already fully released: it has no blocked quantity left.',
    ],
    'stock_block_release_exceeds_remaining' => [
        'title' => 'The release exceeds what remains blocked.',
        'detail' => 'Block :block has :remaining units not yet released and the release requires :requested.',
    ],
    'duplicate_block_in_items' => 'Item :item releases the same block as item :other: each block goes in a single item.',
    'stock_block_notes_required' => 'With the reason Other, the notes explain the block.',
    'operation_not_reversible' => [
        'title' => 'The operation is not reversed from the ledger.',
        'detail' => 'Operation :number belongs to a document or is a reversal: it is reversed from its document, or not at all.',
    ],
    'reversal_item_not_in_operation' => 'The operation has no item :item.',
    'reversal_item_repeated' => 'Item :item is given more than once.',
];
